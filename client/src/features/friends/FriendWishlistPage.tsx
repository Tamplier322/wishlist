import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  useGetWishlistViewQuery,
  useReserveSharedItemMutation,
  useUnreserveSharedItemMutation,
} from '../../api/baseApi';
import { useAppSelector, useAuthStatus } from '../../app/hooks';
import Avatar from '../../components/Avatar';
import EmptyIllustration from '../../components/EmptyIllustration';
import Icon from '../../components/Icon';
import ViewToggle from '../../components/ViewToggle';
import { useT } from '../../i18n';
import { PRIORITY_KEYS } from '../../i18n/labels';
import { getApiErrorMessage } from '../../utils/api-error';
import { groupAndSortByPriority } from '../../utils/priority';
import { PRIORITY_ICONS } from '../../utils/item-icons';
import CommentsModal from '../wishlists/components/CommentsModal';
import OffersModal from '../offers/OffersModal';
import WishDetailsModal from '../wishlists/components/WishDetailsModal';
import WishItemCard from '../wishlists/components/WishItemCard';
import WishItemRow from '../wishlists/components/WishItemRow';
import { selectViewMode } from '../ui/uiSlice';
import type { WishItem } from '../../types';

function byPriority(items: WishItem[]): WishItem[] {
  return groupAndSortByPriority(items, 'default').flatMap((group) => group.items);
}

export default function FriendWishlistPage() {
  const { id } = useParams();
  const { t } = useT();
  const { user } = useAuthStatus();
  const viewMode = useAppSelector(selectViewMode);
  const { data: view, isLoading, isError } = useGetWishlistViewQuery(id ?? '', { skip: !id });
  const [reserve] = useReserveSharedItemMutation();
  const [unreserve] = useUnreserveSharedItemMutation();
  const [error, setError] = useState('');
  const [detailsItem, setDetailsItem] = useState<WishItem | null>(null);
  const [offersItem, setOffersItem] = useState<WishItem | null>(null);
  const [commentsItem, setCommentsItem] = useState<WishItem | null>(null);

  const authorGroups = useMemo(() => {
    if (!view || view.members.length <= 1) return null;
    const map = new Map<string, WishItem[]>();
    for (const item of view.items) {
      const list = map.get(item.authorId) ?? [];
      list.push(item);
      map.set(item.authorId, list);
    }
    return [...map.entries()].map(([authorId, items]) => {
      const member = view.members.find((entry) => entry.userId === authorId);
      return {
        id: authorId,
        name: member?.user.username ?? items[0]?.authorName ?? '',
        color: member?.color ?? items[0]?.authorColor ?? 'var(--sand)',
        items: byPriority(items),
      };
    });
  }, [view]);

  const priorityGroups = view && !authorGroups ? groupAndSortByPriority(view.items, 'default') : [];

  const detailsCurrent = detailsItem
    ? (view?.items.find((item) => item.id === detailsItem.id) ?? detailsItem)
    : null;

  function categoryOf(item: WishItem) {
    return item.categoryId
      ? (view?.categories.find((entry) => entry.id === item.categoryId) ?? null)
      : null;
  }

  function canToggleStatus(item: WishItem): boolean {
    if (!view?.canReserve || item.status === 'purchased') return false;
    if (item.status === 'wanted') return true;
    return item.reservedBy === user?.id;
  }

  async function toggleReserve(item: WishItem): Promise<void> {
    if (!id) return;
    setError('');
    try {
      if (item.reservedBy === user?.id) {
        await unreserve({ wishlistId: id, itemId: item.id }).unwrap();
      } else {
        await reserve({ wishlistId: id, itemId: item.id }).unwrap();
      }
    } catch (err) {
      setError(getApiErrorMessage(err, t('friends.error')));
    }
  }

  const readOnlyProps = {
    canDelete: false,
    canEdit: false,
    draggable: false,
    dragging: false,
    onEdit: () => {},
    onDelete: () => {},
    onOffers: () => {},
    onContextMenu: () => {},
    onDragStart: () => {},
    onDragEnter: () => {},
    onDragEnd: () => {},
  };

  function renderItems(items: WishItem[]) {
    if (viewMode === 'text') {
      return (
        <div className="wish-rows">
          {items.map((item) => (
            <WishItemRow
              key={item.id}
              {...readOnlyProps}
              item={item}
              category={categoryOf(item)}
              canToggleStatus={canToggleStatus(item)}
              onOpen={() => setDetailsItem(item)}
              onOffers={() => setOffersItem(item)}
              onToggleStatus={() => void toggleReserve(item)}
            />
          ))}
        </div>
      );
    }
    return (
      <div className="items-grid">
        {items.map((item) => (
          <WishItemCard
            key={item.id}
            {...readOnlyProps}
            item={item}
            category={categoryOf(item)}
            canToggleStatus={canToggleStatus(item)}
            onOpen={() => setDetailsItem(item)}
            onOffers={() => setOffersItem(item)}
            onComments={() => setCommentsItem(item)}
            onToggleStatus={() => void toggleReserve(item)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="container">
      {isLoading && <div className="spinner" />}

      {isError && (
        <div className="empty-state">
          <EmptyIllustration icon="lock" tone="sand" />
          <h3>{t('friends.privateTitle')}</h3>
          <p>{t('friends.privateText')}</p>
          <Link to="/friends" className="btn btn-primary" style={{ marginTop: 16 }}>
            <Icon name="arrow-right" size={15} />
            {t('friends.title')}
          </Link>
        </div>
      )}

      {view && (
        <>
          <header className="wl-head">
            <div className="wl-head-titles">
              <h1 className="wishlist-title">{view.wishlist.name}</h1>
              {view.wishlist.description && (
                <p className="wl-head-desc">{view.wishlist.description}</p>
              )}
              <div className="wl-meta">
                <Link to={`/friends/${view.owner.id}`} className="badge">
                  <Avatar name={view.owner.username} color={view.owner.avatarColor} size="sm" />
                  {view.owner.username}
                </Link>
                <span className="badge">
                  <Icon
                    name={view.wishlist.visibility === 'public' ? 'sparkles' : 'users'}
                    size={12}
                  />
                  {t(
                    view.wishlist.visibility === 'public'
                      ? 'wishlist.visibilityPublic'
                      : 'wishlist.visibilityFriends',
                  )}
                </span>
                <span className="badge">
                  <Icon name="gift" size={12} />
                  {view.items.length}
                </span>
              </div>
            </div>
            <div className="wl-head-actions">
              <ViewToggle />
            </div>
          </header>

          <div className="members-bar">
            <span className="faint" style={{ marginRight: 4 }}>
              <Icon name="users" size={14} />
              {t('shared.ownerAndMembers')}:
            </span>
            {view.members.map((member) => (
              <span key={member.id} className="member-chip" style={{ borderColor: member.color }}>
                <Avatar name={member.user.username} color={member.color} size="sm" />
                {member.user.username}
                {member.role === 'owner' && <span className="role">{t('wishlist.ownerBadge')}</span>}
              </span>
            ))}
          </div>

          {error && <div className="error-banner">{error}</div>}

          {view.items.length === 0 ? (
            <div className="empty-state">
              <EmptyIllustration icon="gift" tone="sage" />
              <h3>{t('shared.noItems')}</h3>
            </div>
          ) : authorGroups ? (
            authorGroups.map((group) => (
              <section key={group.id} className="priority-group">
                <div className="priority-group-title">
                  <span className="member-chip" style={{ borderColor: group.color }}>
                    <Avatar name={group.name} color={group.color} size="sm" />
                    {group.name}
                  </span>
                  <span className="priority-count">{group.items.length}</span>
                </div>
                {renderItems(group.items)}
              </section>
            ))
          ) : (
            priorityGroups.map((group) => (
              <section key={group.priority} className="priority-group">
                <div className="priority-group-title" data-priority={group.priority}>
                  <span className="priority-icon">
                    <Icon name={PRIORITY_ICONS[group.priority]} size={14} />
                  </span>
                  {t(PRIORITY_KEYS[group.priority])}
                  <span className="priority-count">{group.items.length}</span>
                </div>
                {renderItems(group.items)}
              </section>
            ))
          )}
        </>
      )}

      {detailsCurrent && (
        <WishDetailsModal
          item={detailsCurrent}
          category={categoryOf(detailsCurrent)}
          canComment
          onClose={() => setDetailsItem(null)}
          onComments={() => {
            setCommentsItem(detailsCurrent);
            setDetailsItem(null);
          }}
        />
      )}

      {offersItem && <OffersModal item={offersItem} onClose={() => setOffersItem(null)} />}

      {commentsItem && (
        <CommentsModal item={commentsItem} onClose={() => setCommentsItem(null)} />
      )}
    </div>
  );
}
