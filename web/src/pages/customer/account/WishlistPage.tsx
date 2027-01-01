import { useState } from 'react';
import { Heart, Store as StoreIcon } from 'lucide-react';
import { Card, EmptyState, ErrorState, LinkButton, Tabs } from '@/components/ui';
import { ItemCard, ItemCardSkeleton, StoreCard, StoreCardSkeleton, useWishlist } from '@/components/shop';

type Tab = 'items' | 'stores';

// The account content column is narrower than a full storefront page, so the grids use fewer columns.
const ITEMS_GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4';
const STORES_GRID = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';

export default function WishlistPage() {
  const w = useWishlist();
  const [tab, setTab] = useState<Tab>('items');
  const items = w.data?.items ?? [];
  const stores = w.data?.stores ?? [];

  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Favourites</h1>
        <p className="mt-1 text-sm text-muted">Items and stores you've saved — tap the heart anywhere to add more.</p>
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { value: 'items', label: 'Items', count: w.data ? items.length : undefined },
          { value: 'stores', label: 'Stores', count: w.data ? stores.length : undefined },
        ]}
        className="mb-5"
      />

      {w.query.isLoading ? (
        tab === 'items' ? (
          <div className={ITEMS_GRID}>
            {Array.from({ length: 8 }, (_, i) => (
              <ItemCardSkeleton key={i} />
            ))}
          </div>
        ) : (
          <div className={STORES_GRID}>
            {Array.from({ length: 6 }, (_, i) => (
              <StoreCardSkeleton key={i} />
            ))}
          </div>
        )
      ) : w.query.isError ? (
        <Card>
          <ErrorState error={w.query.error} onRetry={() => w.query.refetch()} />
        </Card>
      ) : tab === 'items' ? (
        items.length ? (
          <div className={ITEMS_GRID}>
            {items.map((i) => (
              <ItemCard key={i.id} item={i} />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={<Heart />}
              title="No favourite items yet"
              description="Tap the heart on any product to save it here and reorder it in seconds."
              action={<LinkButton to="/">Explore products</LinkButton>}
            />
          </Card>
        )
      ) : stores.length ? (
        <div className={STORES_GRID}>
          {stores.map((s) => (
            <StoreCard key={s.id} store={s} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<StoreIcon />}
            title="No favourite stores yet"
            description="Save the restaurants and shops you love to find them faster next time."
            action={<LinkButton to="/">Browse stores</LinkButton>}
          />
        </Card>
      )}
    </>
  );
}
