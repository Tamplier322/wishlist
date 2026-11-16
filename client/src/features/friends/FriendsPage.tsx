import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  useCancelFriendRequestMutation,
  useGetFriendsQuery,
  useRemoveFriendMutation,
  useRespondFriendRequestMutation,
  useSendFriendRequestMutation,
} from '../../api/baseApi';
import { useAppDispatch } from '../../app/hooks';
import { pushEvent } from '../notifications/notificationsSlice';
import Avatar from '../../components/Avatar';
import EmptyIllustration from '../../components/EmptyIllustration';
import Icon from '../../components/Icon';
import { useDialog } from '../../components/DialogProvider';
import { CardGridSkeleton } from '../../components/Skeleton';
import { useT } from '../../i18n';
import { getApiErrorMessage } from '../../utils/api-error';
import type { FriendRequest } from '../../types';

export default function FriendsPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { confirm, alert: showAlert } = useDialog();
  const { data, isLoading } = useGetFriendsQuery();
  const [sendRequest, { isLoading: sending }] = useSendFriendRequestMutation();
  const [respondRequest] = useRespondFriendRequestMutation();
  const [cancelRequest] = useCancelFriendRequestMutation();
  const [removeFriend] = useRemoveFriendMutation();

  const [username, setUsername] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function handleAdd(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError('');
    setNotice('');
    const value = username.trim();
    if (!value) return;
    try {
      await sendRequest({ username: value }).unwrap();
      setUsername('');
      setNotice(t('friends.requestSent'));
      dispatch(pushEvent({ text: t('friends.notifySent', { name: value }), kind: 'info' }));
    } catch (err) {
      setError(getApiErrorMessage(err, t('friends.error')));
    }
  }

  async function handleRespond(request: FriendRequest, accept: boolean): Promise<void> {
    setError('');
    try {
      await respondRequest({ id: request.id, accept }).unwrap();
      if (accept) {
        dispatch(
          pushEvent({ text: t('friends.notifyAccepted', { name: request.user.username }), kind: 'success' }),
        );
      }
    } catch (err) {
      await showAlert(getApiErrorMessage(err, t('friends.error')));
    }
  }

  async function handleRemove(friendId: string, name: string): Promise<void> {
    const ok = await confirm({
      title: t('friends.removeTitle'),
      message: t('friends.removeConfirm', { name }),
      confirmLabel: t('friends.remove'),
      danger: true,
    });
    if (!ok) return;
    try {
      await removeFriend(friendId).unwrap();
      dispatch(pushEvent({ text: t('friends.notifyRemoved', { name }), kind: 'info' }));
    } catch (err) {
      await showAlert(getApiErrorMessage(err, t('friends.error')));
    }
  }

  const friends = data?.friends ?? [];
  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];

  return (
    <div className="container">
      <h1 className="section-title">
        <Icon name="users" size={20} />
        {t('friends.title')}
      </h1>

      <form className="friends-add" onSubmit={handleAdd}>
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="friend-username">{t('friends.addLabel')}</label>
          <input
            id="friend-username"
            className="input"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder={t('friends.addPlaceholder')}
            autoComplete="off"
          />
        </div>
        <button className="btn btn-accent" type="submit" disabled={sending || !username.trim()}>
          <Icon name="plus" size={15} />
          {t('friends.add')}
        </button>
      </form>

      {notice && <div className="success-note">{notice}</div>}
      {error && <div className="error-banner">{error}</div>}

      {incoming.length > 0 && (
        <section className="friends-section">
          <h2 className="section-title" style={{ fontSize: 16 }}>
            {t('friends.incoming')}
          </h2>
          <ul className="friends-requests">
            {incoming.map((request) => (
              <li key={request.id} className="friends-request">
                <Avatar name={request.user.username} color={request.user.avatarColor} size="sm" />
                <span className="friends-name">{request.user.username}</span>
                <div className="friends-request-actions">
                  <button
                    className="btn btn-sm btn-accent"
                    onClick={() => void handleRespond(request, true)}
                  >
                    {t('friends.accept')}
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => void handleRespond(request, false)}
                  >
                    {t('friends.decline')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {outgoing.length > 0 && (
        <section className="friends-section">
          <h2 className="section-title" style={{ fontSize: 16 }}>
            {t('friends.outgoing')}
          </h2>
          <ul className="friends-requests">
            {outgoing.map((request) => (
              <li key={request.id} className="friends-request">
                <Avatar name={request.user.username} color={request.user.avatarColor} size="sm" />
                <span className="friends-name">{request.user.username}</span>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => void cancelRequest(request.id)}
                >
                  {t('friends.cancel')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="friends-section">
        <h2 className="section-title" style={{ fontSize: 16 }}>
          {t('friends.list')}
        </h2>
        {isLoading ? (
          <CardGridSkeleton count={2} />
        ) : friends.length === 0 ? (
          <div className="empty-state">
            <EmptyIllustration icon="users" tone="sand" />
            <h3>{t('friends.emptyTitle')}</h3>
            <p>{t('friends.emptyText')}</p>
          </div>
        ) : (
          <ul className="friends-list">
            {friends.map((friend) => (
              <li
                key={friend.user.id}
                className="friends-row friends-row-clickable"
                onClick={() => navigate(`/friends/${friend.user.id}`)}
              >
                <Avatar name={friend.user.username} color={friend.user.avatarColor} size="sm" />
                <div className="friends-main">
                  <strong>{friend.user.username}</strong>
                  <span className="faint">
                    {t('friends.since', { date: friend.since.slice(0, 10) })}
                  </span>
                </div>
                <div className="friends-row-actions">
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleRemove(friend.user.id, friend.user.username);
                    }}
                  >
                    <Icon name="trash" size={14} />
                    {t('friends.remove')}
                  </button>
                  <Icon name="arrow-right" size={16} className="friends-row-chevron" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
