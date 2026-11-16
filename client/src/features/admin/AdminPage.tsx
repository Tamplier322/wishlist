import { useEffect, useMemo, useState } from 'react';
import {
  useAdminDeleteUserMutation,
  useAdminDeleteWishlistMutation,
  useAdminGetStatsQuery,
  useAdminGetUserQuery,
  useAdminListEventsQuery,
  useAdminListUsersQuery,
  useAdminListWishlistsQuery,
  useAdminMetricsOverviewQuery,
  useAdminMetricsSnapshotMutation,
  useAdminRevokeUserMutation,
  useAdminUpdateUserMutation,
  useAdminUserMetricsHistoryQuery,
  useAdminUserMetricsQuery,
} from '../../api/baseApi';
import { useAppDispatch, useAuthStatus } from '../../app/hooks';
import Avatar from '../../components/Avatar';
import Icon, { type IconName } from '../../components/Icon';
import Modal from '../../components/Modal';
import { useDialog } from '../../components/DialogProvider';
import { useT, type TranslationKey } from '../../i18n';
import { getApiErrorMessage } from '../../utils/api-error';
import { pushToast } from '../notifications/notificationsSlice';
import type {
  AdminAuthEventRow,
  AdminUser,
  MetricCounter,
  UserRole,
} from '../../types';

type Section = 'overview' | 'users' | 'wishlists' | 'events' | 'metrics';

const SECTIONS: ReadonlyArray<{ id: Section; label: TranslationKey; icon: IconName }> = [
  { id: 'overview', label: 'admin.nav.overview', icon: 'grid' },
  { id: 'metrics', label: 'admin.metrics.tab', icon: 'star' },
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
  logout: 'admin.events.logout',
  session_revoked: 'admin.events.session_revoked',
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

interface MetricListProps {
  title: string;
  items: MetricCounter[];
}

function MetricList({ title, items }: MetricListProps) {
  const { t } = useT();
  return (
    <div className="admin-metric-card">
      <h4>{title}</h4>
      {items.length === 0 ? (
        <p className="faint">{t('admin.metrics.none')}</p>
      ) : (
        <ul className="admin-detail-list">
          {items.map((item) => (
            <li key={item.userId}>
              <strong>@{item.username}</strong>
              <span className="faint">{item.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface MetricRowProps {
  label: string;
  value: string | number;
}

function MetricRow({ label, value }: MetricRowProps) {
  return (
    <div className="admin-metric-row">
      <span className="faint">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatMetricMoney(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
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

  const metricsOverview = useAdminMetricsOverviewQuery(undefined, {
    skip: !isAdmin || section !== 'metrics',
  });
  const userMetrics = useAdminUserMetricsQuery(selectedUserId ?? '', { skip: !selectedUserId });
  const metricsHistory = useAdminUserMetricsHistoryQuery(
    { id: selectedUserId ?? '', days: 90 },
    { skip: !selectedUserId },
  );
  const [runSnapshot, { isLoading: snapshotLoading }] = useAdminMetricsSnapshotMutation();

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

  const overviewCards: Array<[TranslationKey, string | number]> = metricsOverview.data
    ? [
        ['admin.stats.users', metricsOverview.data.totalUsers],
        ['admin.metrics.active30d', metricsOverview.data.activeUsers30d],
        ['admin.stats.wishlists', metricsOverview.data.totalWishlists],
        ['admin.stats.items', metricsOverview.data.totalItems],
        ['admin.metrics.colPurchased', metricsOverview.data.totalPurchased],
        ['admin.metrics.colReserved', metricsOverview.data.totalReserved],
        ['admin.stats.comments', metricsOverview.data.totalComments],
        ['admin.stats.invites', metricsOverview.data.totalInvites],
        ['admin.metrics.logins', metricsOverview.data.totalLogins],
        ['admin.metrics.totalWishValue', formatMetricMoney(metricsOverview.data.totalWishValue)],
      ]
    : [];

  async function handleSnapshot(): Promise<void> {
    try {
      const result = await runSnapshot().unwrap();
      notify(t('admin.metrics.snapshotDone', { count: result.stored }));
    } catch (error) {
      notify(getApiErrorMessage(error, t('admin.title')), 'error');
    }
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

      {section === 'metrics' && (
        <section className="admin-section">
          <div className="admin-toolbar">
            <h3 className="admin-subtitle">{t('admin.metrics.overviewTitle')}</h3>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => void handleSnapshot()}
              disabled={snapshotLoading}
            >
              <Icon name="retry" size={15} />
              {t('admin.metrics.snapshot')}
            </button>
          </div>

          {metricsOverview.isLoading ? (
            <p className="faint">{t('common.loading')}</p>
          ) : (
            metricsOverview.data && (
              <>
                <div className="admin-stats">
                  {overviewCards.map(([label, value]) => (
                    <div key={label} className="admin-stat-card">
                      <span className="admin-stat-value">{value}</span>
                      <span className="admin-stat-label">{t(label)}</span>
                    </div>
                  ))}
                </div>

                <div className="admin-metric-grid">
                  <MetricList
                    title={t('admin.metrics.topByItems')}
                    items={metricsOverview.data.topByItems}
                  />
                  <MetricList
                    title={t('admin.metrics.topByPurchased')}
                    items={metricsOverview.data.topByPurchased}
                  />
                  <MetricList
                    title={t('admin.metrics.topReservers')}
                    items={metricsOverview.data.topReservers}
                  />
                  <div className="admin-metric-card">
                    <h4>{t('admin.metrics.topWishlists')}</h4>
                    {metricsOverview.data.topWishlists.length === 0 ? (
                      <p className="faint">{t('admin.metrics.none')}</p>
                    ) : (
                      <ul className="admin-detail-list">
                        {metricsOverview.data.topWishlists.map((wishlist) => (
                          <li key={wishlist.wishlistId}>
                            <strong>{wishlist.name}</strong>
                            <span className="faint">
                              @{wishlist.ownerUsername} · {wishlist.itemCount} ·{' '}
                              {wishlist.purchasedCount}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </>
            )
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

              <h4>{t('admin.metrics.userTitle')}</h4>
              {userMetrics.data ? (
                <>
                  <div className="admin-metric-list">
                    <MetricRow
                      label={t('admin.metrics.wishlistsOwned')}
                      value={userMetrics.data.wishlistsOwned}
                    />
                    <MetricRow
                      label={t('admin.metrics.colCreated')}
                      value={userMetrics.data.itemsCreated}
                    />
                    <MetricRow
                      label={t('admin.metrics.colPurchased')}
                      value={userMetrics.data.itemsPurchased}
                    />
                    <MetricRow
                      label={t('admin.metrics.reservedByOthers')}
                      value={userMetrics.data.itemsReservedByOthers}
                    />
                    <MetricRow
                      label={t('admin.metrics.reservationsMade')}
                      value={userMetrics.data.reservationsMade}
                    />
                    <MetricRow
                      label={t('admin.metrics.reservationsReceived')}
                      value={userMetrics.data.reservationsReceived}
                    />
                    <MetricRow
                      label={t('admin.metrics.commentsWritten')}
                      value={userMetrics.data.commentsWritten}
                    />
                    <MetricRow
                      label={t('admin.metrics.commentsReceived')}
                      value={userMetrics.data.commentsReceived}
                    />
                    <MetricRow
                      label={t('admin.metrics.invitesSent')}
                      value={userMetrics.data.invitesSent}
                    />
                    <MetricRow
                      label={t('admin.metrics.invitesReceived')}
                      value={userMetrics.data.invitesReceived}
                    />
                    <MetricRow
                      label={t('admin.metrics.memberships')}
                      value={userMetrics.data.memberships}
                    />
                    <MetricRow
                      label={t('admin.metrics.logins')}
                      value={userMetrics.data.loginCount}
                    />
                    <MetricRow
                      label={t('admin.metrics.totalWishValue')}
                      value={formatMetricMoney(userMetrics.data.totalWishValue)}
                    />
                    <MetricRow
                      label={t('admin.metrics.purchasedValue')}
                      value={formatMetricMoney(userMetrics.data.purchasedValue)}
                    />
                    <MetricRow
                      label={t('admin.metrics.lastLogin')}
                      value={
                        userMetrics.data.lastLoginAt
                          ? formatDateTime(userMetrics.data.lastLoginAt)
                          : '—'
                      }
                    />
                  </div>

                  <h4>{t('admin.metrics.topReserversOf')}</h4>
                  {userMetrics.data.topReservers.length === 0 ? (
                    <p className="faint">{t('admin.metrics.none')}</p>
                  ) : (
                    <ul className="admin-detail-list">
                      {userMetrics.data.topReservers.map((reserver) => (
                        <li key={reserver.userId}>
                          <strong>@{reserver.username}</strong>
                          <span className="faint">{reserver.count}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <p className="faint">{t('common.loading')}</p>
              )}

              <h4>{t('admin.metrics.history', { days: 90 })}</h4>
              {metricsHistory.data && metricsHistory.data.items.length > 0 ? (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{t('admin.metrics.colDate')}</th>
                        <th>{t('admin.metrics.colCreated')}</th>
                        <th>{t('admin.metrics.colPurchased')}</th>
                        <th>{t('admin.metrics.colReserved')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {metricsHistory.data.items.map((row) => (
                        <tr key={row.day}>
                          <td>{row.day}</td>
                          <td>{row.payload.itemsCreated}</td>
                          <td>{row.payload.itemsPurchased}</td>
                          <td>{row.payload.itemsReservedByOthers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="faint">{t('admin.metrics.noHistory')}</p>
              )}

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
