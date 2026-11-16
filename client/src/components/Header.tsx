import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch, useAppSelector, useAuthStatus, useLogout } from '../app/hooks';
import { toggleTheme } from '../features/ui/uiSlice';
import CurrencyRatesModal from '../features/settings/CurrencyRatesModal';
import { useT, type Lang } from '../i18n';
import { CURRENCIES, setBaseCurrency, useCurrency, type Currency } from '../utils/currency';
import Avatar from './Avatar';
import BurgerMenu from './BurgerMenu';
import Icon from './Icon';
import NotificationsBell from './NotificationsBell';


function LanguageSwitcher() {
  const { lang, setLang } = useT();
  const options: ReadonlyArray<{ value: Lang; label: string }> = [
    { value: 'ru', label: 'RU' },
    { value: 'en', label: 'EN' },
  ];

  return (
    <div className="lang-switch" role="group" aria-label="Language">
      {options.map((option) => (
        <button
          key={option.value}
          className={lang === option.value ? 'active' : ''}
          onClick={() => setLang(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function SettingsMenu() {
  const { t } = useT();
  const { base } = useCurrency();
  const [open, setOpen] = useState(false);
  const [ratesOpen, setRatesOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(event: MouseEvent): void {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  return (
    <div className="header-settings" ref={ref}>
      <button
        className="btn btn-icon"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('header.settings')}
        title={t('header.settings')}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon name="settings" size={17} />
      </button>
      {open && (
        <div className="header-settings-panel" role="menu">
          <div className="settings-row">
            <span className="settings-label">{t('header.language')}</span>
            <LanguageSwitcher />
          </div>
          <div className="settings-row">
            <span className="settings-label">{t('currency.label')}</span>
            <select
              className="currency-switch select"
              value={base}
              onChange={(event) => setBaseCurrency(event.target.value as Currency)}
              aria-label={t('currency.label')}
            >
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            role="menuitem"
            className="context-menu-item"
            onClick={() => {
              setRatesOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="chart" size={15} />
            {t('currencyRates.open')}
          </button>
        </div>
      )}
      {ratesOpen && <CurrencyRatesModal onClose={() => setRatesOpen(false)} />}
    </div>
  );
}

interface HeaderProps {

  guestMode?: boolean;

  publicMode?: boolean;
}

export default function Header({ guestMode = false, publicMode = false }: HeaderProps) {
  const { t } = useT();
  const { user } = useAuthStatus();
  const logout = useLogout();
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.ui.theme);

  return (
    <header className="header">
      <div className="container header-inner">
        <Link to={guestMode ? '/guest' : publicMode ? '/' : '/dashboard'} className="logo">
          <span className="logo-mark">
            <Icon name="gift" size={18} />
          </span>
          Wishlist
        </Link>

        <div className="header-actions">
          {!publicMode && !guestMode && user && (
            <nav className="header-nav">
              <Link to="/dashboard" className="btn btn-sm btn-ghost">
                <Icon name="grid" size={15} />
                {t('header.dashboard')}
              </Link>
              <Link to="/friends" className="btn btn-sm btn-ghost">
                <Icon name="users" size={15} />
                {t('friends.title')}
              </Link>
              {user.role === 'admin' && (
                <Link to="/admin" className="btn btn-sm btn-ghost">
                  <Icon name="settings" size={15} />
                  {t('admin.open')}
                </Link>
              )}
            </nav>
          )}

          <button
            className="btn btn-icon theme-toggle"
            onClick={() => dispatch(toggleTheme())}
            aria-label={t('common.toggleTheme')}
            title={t('common.toggleTheme')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
          </button>

          {!publicMode && !guestMode && user && <NotificationsBell />}

          {publicMode ? (
            <Link to="/register" className="btn btn-sm btn-accent">
              {t('header.createOwn')}
            </Link>
          ) : guestMode || !user ? (
            <>
              <Link to="/" className="btn btn-sm">
                {t('header.login')}
              </Link>
              <span className="badge">
                <Icon name="sparkles" size={13} />
                {t('header.guestBadge')}
              </span>
            </>
          ) : (
            <>
              <SettingsMenu />
              <Link
                to="/profile"
                className="header-user"
                title={t('header.profile')}
                aria-label={t('header.profile')}
              >
                <Avatar
                  name={user.displayName || user.username}
                  color={user.avatarColor}
                  size="sm"
                  image={user.avatarImage}
                />
                <span className="header-user-name">{user.displayName || user.username}</span>
              </Link>
              <button className="btn btn-sm btn-ghost" onClick={logout}>
                <Icon name="logout" size={15} />
                {t('header.logout')}
              </button>
            </>
          )}

          <div className="burger-only">
            <BurgerMenu guestMode={guestMode} />
          </div>
        </div>
      </div>
    </header>
  );
}
