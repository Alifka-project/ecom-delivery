import Stripe from 'stripe';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { badRequest, notFound } from './errors.js';
import { confirmOrderPayment } from './orderFlow.js';
import { notify } from './notify.js';
import { formatMoney, getSettings } from './settings.js';
import { creditWallet } from './wallet.js';
import { randomCode, round2 } from './util.js';

const stripe = config.stripe.secretKey ? new Stripe(config.stripe.secretKey) : null;

export const activeGateway = () => (stripe ? 'stripe' : 'sandbox');

/**
 * Creates a payment intent for an order or a wallet top-up.
 * - sandbox: the web app renders a built-in test checkout at /pay/:ref
 * - stripe:  the customer is redirected to Stripe Checkout
 */
export async function createPayment(input: { userId: number; purpose: 'order' | 'wallet_topup'; amount: number; orderId?: number; label: string }) {
  const amount = round2(input.amount);
  if (amount <= 0) throw badRequest('Invalid payment amount');
  const ref = 'PAY' + randomCode(14);
  const gateway = activeGateway();
  const payment = await prisma.payment.create({
    data: { ref, userId: input.userId, orderId: input.orderId, purpose: input.purpose, amount, gateway },
  });
  if (gateway === 'stripe' && stripe) {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: ref,
      metadata: { ref },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: config.stripe.currency,
            unit_amount: Math.round(amount * 100),
            product_data: { name: input.label },
          },
        },
      ],
      success_url: `${config.webUrl}/payment/result?ref=${ref}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${config.webUrl}/payment/result?ref=${ref}&canceled=1`,
    });
    await prisma.payment.update({ where: { id: payment.id }, data: { externalId: session.id } });
    return { ref, gateway, redirectUrl: session.url as string };
  }
  return { ref, gateway, redirectPath: `/pay/${ref}` };
}

/** Idempotently marks a payment as succeeded/failed and applies its effect. */
export async function completePayment(ref: string, success: boolean) {
  const payment = await prisma.payment.findUnique({ where: { ref } });
  if (!payment) throw notFound('Payment not found');
  if (payment.status !== 'pending') return payment;
  if (!success) {
    return prisma.payment.update({ where: { id: payment.id }, data: { status: 'failed' } });
  }
  const claimed = await prisma.payment.updateMany({ where: { id: payment.id, status: 'pending' }, data: { status: 'success' } });
  if (claimed.count === 0) return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });

  if (payment.purpose === 'wallet_topup') {
    await prisma.$transaction((tx) => creditWallet(tx, payment.userId, payment.amount, 'add_fund', payment.ref, `Paid online${payment.gateway === 'stripe' ? ' by card' : ''} · ref ${payment.ref}`));
    await notify(payment.userId, { title: 'Wallet topped up', body: `${formatMoney(payment.amount, await getSettings())} has been added to your wallet.`, type: 'general' });
  } else if (payment.orderId) {
    const order = await prisma.order.findUnique({ where: { id: payment.orderId } });
    if (order?.status === 'awaiting_payment') {
      await confirmOrderPayment(order.id);
    } else if (order && order.paymentStatus !== 'paid') {
      // Order was canceled meanwhile — credit the customer's wallet so no money is lost.
      await prisma.$transaction((tx) => creditWallet(tx, payment.userId, payment.amount, 'order_refund', order.code, `Refund — order #${order.code} was closed before payment completed`));
    }
  }
  return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
}

export async function verifyStripeSession(ref: string) {
  const payment = await prisma.payment.findUnique({ where: { ref } });
  if (!payment) throw notFound('Payment not found');
  if (payment.gateway !== 'stripe' || !stripe || !payment.externalId) return payment;
  if (payment.status !== 'pending') return payment;
  const session = await stripe.checkout.sessions.retrieve(payment.externalId);
  if (session.payment_status === 'paid') return completePayment(ref, true);
  if (session.status === 'expired') return completePayment(ref, false);
  return payment;
}

export function stripeWebhookEvent(rawBody: Buffer, signature: string | undefined) {
  if (!stripe || !config.stripe.webhookSecret || !signature) return null;
  return stripe.webhooks.constructEvent(rawBody, signature, config.stripe.webhookSecret);
}
