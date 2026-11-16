import { useEffect, useMemo, useState } from 'react';
import {
  useAdminDeleteUserMutation,
  useAdminDeleteWishlistMutation,
  useAdminGetStatsQuery,
  useAdminGetUserQuery,
  useAdminListEventsQuery,
  useAdminListUsersQuery,
  useAdminListWishlistsQuery,
  useAdminRevokeUserMutation,
  useAdminUpdateUserMutation,
} from '../../api/baseApi';
import { useAppDispatch, useAuthStatus } from '../../app/hooks';
import Avatar from '../../components/Avatar';
import Icon, { type IconName } from '../../components/Icon';
import Modal from '../../components/Modal';
import { useDialog } from '../../components/DialogProvider';
import { useT, type TranslationKey } from '../../i18n';
import { getApiErrorMessage } from '../../utils/api-error';
import { pushToast } from '../notifications/notificationsSlice';
import type { AdminAuthEventRow, AdminUser, UserRole } from '../../types';

type Section = 'overview' | 'users' | 'wishlists' | 'events';

const SECTIONS: ReadonlyArray<{ id: Section; label: TranslationKey; icon: IconName }> = [
  { id: 'overview', label: 'admin.nav.overview', icon: 'grid' },
  { id: 'users', label: 'admin.nav.users', icon: 'users' },
  { id: 'wishlists', label: 'admin.nav.wishlists', icon: 'book' },
  { id: 'events', label: 'admin.nav.events', icon: 'clock' },
];

const PAGE_SIZE = 20;

const EVENT_KEYS: Record<AdminAuthEventRow['event'], TranslationKey> = {
  login: 'admin.events.login',
  login_failed: 'admin.events.login_failed',
  oauth_login: 'admin.events.oauth_login',
  password_set: 'admin.events.password_set',
  token_reuse: 'admin.events.token_reuse',
};

interface PagerProps {
  page: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}

function Pager({ page, total, pageSize, onChange }: PagerProps) {
  const { t } = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="admin-pager">
      <button
        className="btn btn-sm btn-ghost"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {t('admin.prev')}
      </button>
      <span className="admin-pager-info">{t('admin.page', { page, pages })}</span>
      <button
        className="btn btn-sm btn-ghost"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        {t('admin.next')}
      </button>
    </div>
  );
}

export default function AdminPage() {
  const { t, formatDate, formatDateTime } = useT();
  const { user } = useAuthStatus();
  const dispatch = useAppDispatch();
  const { confirm } = useDialog();

  const [section, setSection] = useState<Section>('overview');
  const [userPage, setUserPage] = useState(1);
  const [userSearch, setUserSearch] = useState('');
  const [wishlistPage, setWishlistPage] = useState(1);
  const [wishlistSearch, setWishlistSearch] = useState('');
  const [eventPage, setEventPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    document.title = `Wishlist — ${t('admin.title')}`;
  }, [t]);

  const stats = useAdminGetStatsQuery(undefined, { skip: !isAdmin || section !== 'overview' });
  const users = useAdminListUsersQuery(
    { page: userPage, pageSize: PAGE_SIZE, search: userSearch || undefined },
    { skip: !isAdmin || section !== 'users' },
  );
  const wishlists = useAdminListWishlistsQuery(
    { page: wishlistPage, pageSize: PAGE_SIZE, search: wishlistSearch || undefined },
    { skip: !isAdmin || section !== 'wishlists' },
  );
  const events = useAdminListEventsQuery(
    { page: eventPage, pageSize: PAGE_SIZE },
    { skip: !isAdmin || section !== 'events' },
  );
  const detail = useAdminGetUserQuery(selectedUserId ?? '', { skip: !selectedUserId });

  const [updateUser] = useAdminUpdateUserMutation();
  const [deleteUser] = useAdminDeleteUserMutation();
  const [revokeUser] = useAdminRevokeUserMutation();
  const [deleteWishlist] = useAdminDeleteWishlistMutation();

  const detailUser = detail.data?.user;

  const statCards = useMemo(
    () =>
      stats.data
        ? ([
            ['admin.stats.users', stats.data.users],
            ['admin.stats.wishlists', stats.data.wishlists],
            ['admin.stats.items', stats.data.items],
            ['admin.stats.comments', stats.data.comments],
            ['admin.stats.invites', stats.data.invites],
            ['admin.stats.events', stats.data.events],
            ['admin.stats.authEvents', stats.data.authEvents],
          ] as Array<[TranslationKey, number]>)
        : [],
    [stats.data],
  );

  function notify(text: string, kind: 'success' | 'error' = 'success'): void {
    dispatch(pushToast({ text, kind }));
  }

  async function handleRoleChange(target: AdminUser, role: UserRole): Promise<void> {
    try {
      await updateUser({ id: target.id, role }).unwrap();
      notify(t('admin.role'));
    } catch (error) {
      notify(getApiErrorMessage(error, t('admin.title')), 'error');
    }
  }

  async function handleBlockToggle(target: AdminUser): Promise<void> {
    try {
      await updateUser({ id: target.id, isBlocked: !target.isBlocked }).unwrap();
      notify(t('admin.role'));
    } catch (error) {
      notify(getApiErrorMessage(error, t('admin.title')), 'error');
    }
  }

  async function handleRevoke(target: AdminUser): Promise<void> {
    try {
      await revokeUser(target.id).unwrap();
      notify(t('admin.revokeDone'));
    } catch (error) {
      notify(getApiErrorMessage(error, t('admin.title')), 'error');
    }
  }

  async function handleDeleteUser(target: AdminUser): Promise<void> {
    const name = target.displayName || target.username;
    const ok = await confirm({
      title: t('common.confirmDelete'),
      message: t('admin.confirmDeleteUser', { name }),
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;
    try {
      await deleteUser(target.id).unwrap();
      setSelectedUserId(null);
      notify(t('common.delete'));
    } catch (error) {
      notify(getApiErrorMessage(error, t('common.delete')), 'error');
    }
  }

  async function handleDeleteWishlist(id: string, name: string): Promise<void> {
    const ok = await confirm({
      title: t('common.confirmDelete'),
      message: t('admin.confirmDeleteWishlist', { name }),
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;
    try {
      await deleteWishlist(id).unwrap();
      notify(t('common.delete'));
    } catch (error) {
      notify(getApiErrorMessage(error, t('common.delete')), 'error');
    }
  }

  if (!isAdmin) {
    return (
      <div className="container admin-forbidden">
        <Icon name="lock" size={28} />
        <h2>{t('admin.forbidden')}</h2>
      </div>
    );
  }

  return (
    <div className="container admin">
      <header className="admin-head">
        <div>
          <h1 className="admin-title">
            <Icon name="settings" size={22} />
            {t('admin.title')}
          </h1>
          <p className="faint">@{user?.username}</p>
        </div>
      </header>

      <nav className="admin-nav" aria-label={t('admin.title')}>
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`admin-nav-item ${section === item.id ? 'is-active' : ''}`}
            onClick={() => setSection(item.id)}
          >
            <Icon name={item.icon} size={16} />
            {t(item.label)}
          </button>
        ))}
      </nav>

      {section === 'overview' && (
        <section className="admin-section">
          {stats.isLoading ? (
            <p className="faint">{t('common.loading')}</p>
          ) : (
            <div className="admin-stats">
              {statCards.map(([label, value]) => (
                <div key={label} className="admin-stat-card">
                  <span className="admin-stat-value">{value}</span>
                  <span className="admin-stat-label">{t(label)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {section === 'users' && (
        <section className="admin-section">
          <div className="admin-toolbar">
            <div className="admin-search">
              <Icon name="search" size={16} />
              <input
                className="input"
                value={userSearch}
                placeholder={t('admin.searchUsers')}
                onChange={(event) => {
                  setUserSearch(event.target.value);
                  setUserPage(1);
                }}
              />
            </div>
            {users.data && (
              <span className="faint">{t('admin.total', { count: users.data.total })}</span>
            )}
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.user')}</th>
                  <th>{t('admin.role')}</th>
                  <th>{t('admin.created')}</th>
                  <th aria-label={t('admin.title')} />
                </tr>
              </thead>
              <tbody>
                {users.data?.items.map((item) => (
                  <tr key={item.id} className={item.isBlocked ? 'is-blocked' : ''}>
                    <td>
                      <button
                        type="button"
                        className="admin-user-cell"
                        onClick={() => setSelectedUserId(item.id)}
                      >
                        <Avatar
                          name={item.displayName || item.username}
                          color={item.avatarColor}
                          size="sm"
                          image={item.avatarImage}
                        />
                        <span>
                          <strong>{item.displayName || item.username}</strong>
                          <span className="faint">@{item.username}</span>
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className={`admin-tag ${item.role === 'admin' ? 'is-admin' : ''}`}>
                        {t(item.role === 'admin' ? 'admin.roles.admin' : 'admin.roles.user')}
                      </span>
                      {item.isBlocked && (
                        <span className="admin-tag is-blocked">{t('admin.statusBlocked')}</span>
                      )}
                    </td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>
                      <div className="admin-row-actions">
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() =>
                            void handleRoleChange(item, item.role === 'admin' ? 'user' : 'admin')
                          }
                          disabled={item.id === user?.id}
                        >
                          <Icon name="user" size={14} />
                          {t(item.role === 'admin' ? 'admin.makeUser' : 'admin.makeAdmin')}
                        </button>
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() => void handleBlockToggle(item)}
                          disabled={item.id === user?.id}
                        >
                          <Icon name={item.isBlocked ? 'unlock' : 'lock'} size={14} />
                          {t(item.isBlocked ? 'admin.unblock' : 'admin.block')}
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => void handleDeleteUser(item)}
                          disabled={item.id === user?.id}
                          aria-label={t('admin.delete')}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {users.data && users.data.items.length === 0 && (
              <p className="faint admin-empty">{t('admin.empty')}</p>
            )}
          </div>

          {users.data && users.data.total > PAGE_SIZE && (
            <Pager
              page={userPage}
              total={users.data.total}
              pageSize={PAGE_SIZE}
              onChange={setUserPage}
            />
          )}
        </section>
      )}

      {section === 'wishlists' && (
        <section className="admin-section">
          <div className="admin-toolbar">
            <div className="admin-search">
              <Icon name="search" size={16} />
              <input
                className="input"
                value={wishlistSearch}
                placeholder={t('admin.searchWishlists')}
                onChange={(event) => {
                  setWishlistSearch(event.target.value);
                  setWishlistPage(1);
                }}
              />
            </div>
            {wishlists.data && (
              <span className="faint">{t('admin.total', { count: wishlists.data.total })}</span>
            )}
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.nav.wishlists')}</th>
                  <th>{t('admin.owner')}</th>
                  <th>{t('admin.items')}</th>
                  <th>{t('admin.members')}</th>
                  <th>{t('admin.created')}</th>
                  <th aria-label={t('admin.title')} />
                </tr>
              </thead>
              <tbody>
                {wishlists.data?.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      {item.isShared && <span className="admin-tag">link</span>}
                    </td>
                    <td>@{item.ownerUsername}</td>
                    <td>{item.itemCount}</td>
                    <td>{item.memberCount}</td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => void handleDeleteWishlist(item.id, item.name)}
                        aria-label={t('admin.delete')}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {wishlists.data && wishlists.data.items.length === 0 && (
              <p className="faint admin-empty">{t('admin.empty')}</p>
            )}
          </div>

          {wishlists.data && wishlists.data.total > PAGE_SIZE && (
            <Pager
              page={wishlistPage}
              total={wishlists.data.total}
              pageSize={PAGE_SIZE}
              onChange={setWishlistPage}
            />
          )}
        </section>
      )}

      {section === 'events' && (
        <section className="admin-section">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.event')}</th>
                  <th>{t('admin.user')}</th>
                  <th>{t('admin.ip')}</th>
                  <th>{t('admin.agent')}</th>
                  <th>{t('admin.date')}</th>
                </tr>
              </thead>
              <tbody>
                {events.data?.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <span className="admin-tag">{t(EVENT_KEYS[item.event] ?? 'admin.event')}</span>
                    </td>
                    <td>{item.username ? `@${item.username}` : '—'}</td>
                    <td>{item.ip ?? '—'}</td>
                    <td className="admin-agent" title={item.userAgent ?? ''}>
                      {item.userAgent ?? '—'}
                    </td>
                    <td>{formatDateTime(item.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {events.data && events.data.items.length === 0 && (
              <p className="faint admin-empty">{t('admin.empty')}</p>
            )}
          </div>

          {events.data && events.data.total > PAGE_SIZE && (
            <Pager
              page={eventPage}
              total={events.data.total}
              pageSize={PAGE_SIZE}
              onChange={setEventPage}
            />
          )}
        </section>
      )}

      {selectedUserId && (
        <Modal
          title={t('admin.detail.title')}
          onClose={() => setSelectedUserId(null)}
          busy={detail.isLoading}
          busyLabel={t('common.loading')}
        >
          {detail.data && (
            <div className="admin-detail">
              <div className="admin-detail-head">
                <Avatar
                  name={detail.data.user.displayName || detail.data.user.username}
                  color={detail.data.user.avatarColor}
                  image={detail.data.user.avatarImage}
                />
                <div>
                  <strong>{detail.data.user.displayName || detail.data.user.username}</strong>
                  <span className="faint">@{detail.data.user.username}</span>
                  <span className="faint">{detail.data.user.email}</span>
                </div>
              </div>

              <h4>{t('admin.detail.oauth')}</h4>
              {detail.data.oauthAccounts.length === 0 ? (
                <p className="faint">{t('admin.detail.noOauth')}</p>
              ) : (
                <ul className="admin-detail-list">
                  {detail.data.oauthAccounts.map((account) => (
                    <li key={account.provider}>
                      <strong>{account.provider}</strong>
                      <span className="faint">
                        {account.email ?? account.displayName ?? '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <h4>{t('admin.detail.wishlists')}</h4>
              {detail.data.wishlists.length === 0 ? (
                <p className="faint">{t('admin.detail.noWishlists')}</p>
              ) : (
                <ul className="admin-detail-list">
                  {detail.data.wishlists.map((wishlist) => (
                    <li key={wishlist.id}>
                      <strong>{wishlist.name}</strong>
                      <span className="faint">{formatDate(wishlist.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}

              <h4>{t('admin.detail.events')}</h4>
              <ul className="admin-detail-list">
                {detail.data.authEvents.map((event) => (
                  <li key={event.id}>
                    <strong>{t(EVENT_KEYS[event.event] ?? 'admin.event')}</strong>
                    <span className="faint">{formatDateTime(event.createdAt)}</span>
                  </li>
                ))}
              </ul>

              <div className="admin-detail-actions">
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => detailUser && void handleRevoke(detailUser)}
                >
                  <Icon name="retry" size={14} />
                  {t('admin.revoke')}
                </button>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={() => detailUser && void handleDeleteUser(detailUser)}
                  disabled={detailUser?.id === user?.id}
                >
                  <Icon name="trash" size={14} />
                  {t('admin.delete')}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
