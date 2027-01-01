import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { forbidden, notFound } from '../lib/errors.js';
import { completePayment, stripeWebhookEvent, verifyStripeSession } from '../lib/payments.js';
import { getSettings } from '../lib/settings.js';
import { validate } from '../lib/util.js';

const router = Router();

async function ownPayment(req: Request) {
  const payment = await prisma.payment.findUnique({ where: { ref: String(req.params.ref) }, include: { order: { include: { store: true } } } });
  if (!payment) throw notFound('Payment not found');
  if (payment.userId !== req.user!.id) throw forbidden();
  return payment;
}

const view = async (p: Awaited<ReturnType<typeof ownPayment>>) => {
  const settings = await getSettings();
  return {
    ref: p.ref,
    purpose: p.purpose,
    amount: p.amount,
    gateway: p.gateway,
    status: p.status,
    createdAt: p.createdAt,
    merchant: settings.businessName,
    order: p.order ? { id: p.order.id, code: p.order.code, status: p.order.status, orderType: p.order.orderType, storeName: p.order.store?.name } : null,
  };
};

router.get('/payments/:ref', requireAuth, async (req, res) => {
  let payment = await ownPayment(req);
  if (payment.gateway === 'stripe' && payment.status === 'pending') {
    await verifyStripeSession(payment.ref);
    payment = await ownPayment(req);
  }
  res.json(await view(payment));
});

/** Sandbox gateway: the built-in test checkout posts the simulated outcome here. */
router.post('/payments/:ref/sandbox', requireAuth, async (req, res) => {
  const body = validate(z.object({ outcome: z.enum(['success', 'fail']) }), req.body);
  const payment = await ownPayment(req);
  if (payment.gateway !== 'sandbox') throw forbidden('This payment is handled by an external gateway');
  await completePayment(payment.ref, body.outcome === 'success');
  res.json(await view(await ownPayment(req)));
});

router.post('/payments/:ref/cancel', requireAuth, async (req, res) => {
  const payment = await ownPayment(req);
  if (payment.status === 'pending') await prisma.payment.update({ where: { id: payment.id }, data: { status: 'canceled' } });
  res.json(await view(await ownPayment(req)));
});

export async function stripeWebhook(req: Request, res: Response) {
  try {
    const event = stripeWebhookEvent(req.body as Buffer, req.headers['stripe-signature'] as string | undefined);
    if (!event) return res.status(400).send('Webhook not configured');
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as { metadata?: { ref?: string }; payment_status?: string };
      if (session.metadata?.ref && session.payment_status === 'paid') await completePayment(session.metadata.ref, true);
    }
    if (event.type === 'checkout.session.expired') {
      const session = event.data.object as { metadata?: { ref?: string } };
      if (session.metadata?.ref) await completePayment(session.metadata.ref, false);
    }
    res.json({ received: true });
  } catch (e) {
    console.error('stripe webhook error', e);
    res.status(400).send('Invalid webhook');
  }
}

export default router;
