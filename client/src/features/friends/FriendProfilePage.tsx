import { Link, useNavigate, useParams } from 'react-router-dom';
import { useGetFriendProfileQuery } from '../../api/baseApi';
import Avatar from '../../components/Avatar';
import EmptyIllustration from '../../components/EmptyIllustration';
import Icon from '../../components/Icon';
import { CardGridSkeleton } from '../../components/Skeleton';
import { useT } from '../../i18n';

export default function FriendProfilePage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { t } = useT();
  const { data: profile, isLoading, isError } = useGetFriendProfileQuery(userId ?? '', {
    skip: !userId,
  });

  return (
    <div className="container">
      <Link to="/friends" className="btn btn-sm btn-ghost" style={{ marginBottom: 16 }}>
        <Icon name="arrow-right" size={14} className="icon-back" />
        {t('friends.title')}
      </Link>

      {isLoading && <CardGridSkeleton count={3} />}

      {isError && (
        <div className="empty-state">
          <EmptyIllustration icon="users" tone="sand" />
          <h3>{t('friends.noListsTitle')}</h3>
          <p>{t('friends.noListsText')}</p>
        </div>
      )}

      {profile && (
        <>
          <header className="wl-head">
            <div className="wl-head-titles">
              <div className="friends-profile-head">
                <Avatar name={profile.user.username} color={profile.user.avatarColor} />
                <div className="friends-profile-info">
                  <h1 className="wishlist-title">{profile.user.username}</h1>
                  <span className="badge">
                    <Icon name={profile.isFriend ? 'users' : 'user'} size={12} />
                    {profile.isFriend ? t('friends.friendBadge') : t('friends.strangerBadge')}
                  </span>
                </div>
              </div>
            </div>
          </header>

          <section className="friends-section">
            <h2 className="section-title" style={{ fontSize: 16 }}>
              {t('friends.listsOf', { name: profile.user.username })}
            </h2>
            {profile.lists.length === 0 ? (
              <div className="empty-state">
                <EmptyIllustration icon="lock" tone="sand" />
                <h3>{t('friends.noListsTitle')}</h3>
                <p>{t('friends.noListsText')}</p>
              </div>
            ) : (
              <div className="wl-grid">
                {profile.lists.map((wishlist) => (
                  <article
                    key={wishlist.id}
                    className="wl-card"
                    onClick={() => navigate(`/wishlist/${wishlist.id}/view`)}
                  >
                    <div className="wl-card-head">
                      <div className="wl-card-icon">
                        <Icon name="folder" size={20} />
                      </div>
                      <Icon name="arrow-right" size={17} className="wl-card-open" />
                    </div>
                    <div className="wl-card-title">{wishlist.name}</div>
                    {wishlist.description && (
                      <p className="wl-card-desc">{wishlist.description}</p>
                    )}
                    <div className="wl-card-footer">
                      <span className="badge">
                        <Icon
                          name={wishlist.visibility === 'public' ? 'sparkles' : 'users'}
                          size={12}
                        />
                        {t(
                          wishlist.visibility === 'public'
                            ? 'wishlist.visibilityPublic'
                            : 'wishlist.visibilityFriends',
                        )}
                      </span>
                      <span className="faint">
                        {t('friends.itemsCount', { count: wishlist.stats.total })}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
