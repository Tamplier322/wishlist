import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTelegramWebAppLoginMutation } from '../../api/baseApi';
import { tokenStorage } from '../../api/client';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { setTheme } from '../ui/uiSlice';
import { getTelegramWebApp, isTelegramMiniApp } from '../../telegram/webapp';

const ROOT_PATHS = new Set(['/', '/dashboard', '/login', '/register', '/guest']);
const THEME_KEY = 'wl_theme';

export default function TelegramProvider({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useAppSelector((state) => state.ui.theme);
  const [login] = useTelegramWebAppLoginMutation();
  const authStarted = useRef(false);

  useEffect(() => {
    if (!isTelegramMiniApp()) return;
    const webApp = getTelegramWebApp();
    if (!webApp) return;
    webApp.ready();
    webApp.expand();
    webApp.enableClosingConfirmation?.();
    webApp.disableVerticalSwipes?.();
    document.documentElement.classList.add('tg-app');

    if (!localStorage.getItem(THEME_KEY) && webApp.colorScheme === 'dark') {
      dispatch(setTheme('dark'));
    }
    return () => {
      document.documentElement.classList.remove('tg-app');
    };
  }, [dispatch]);

  useEffect(() => {
    if (!isTelegramMiniApp()) return;
    const webApp = getTelegramWebApp();
    if (!webApp) return;
    const dark = theme === 'dark';
    webApp.setHeaderColor(dark ? '#14161f' : '#ffffff');
    webApp.setBackgroundColor(dark ? '#14161f' : '#faf8f4');
  }, [theme]);

  useEffect(() => {
    if (authStarted.current) return;
    if (!isTelegramMiniApp()) return;
    if (tokenStorage.get()) return;
    authStarted.current = true;
    const webApp = getTelegramWebApp();
    if (!webApp) return;
    void login({ initData: webApp.initData })
      .unwrap()
      .then((result) => {
        tokenStorage.set(result.token);
      })
      .catch(() => undefined);
  }, [login]);

  useEffect(() => {
    if (!isTelegramMiniApp()) return;
    const webApp = getTelegramWebApp();
    if (!webApp?.BackButton) return;
    const backButton = webApp.BackButton;
    const atRoot = ROOT_PATHS.has(location.pathname);
    if (atRoot) backButton.hide();
    else backButton.show();
    const handler = (): void => {
      void navigate(-1);
    };
    backButton.onClick(handler);
    return () => backButton.offClick(handler);
  }, [location.pathname, navigate]);

  return <>{children}</>;
}
