const APP_BASE_PATH = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');

export function withAppBase(path: string): string {
  const appPath = path.startsWith('/') ? path : `/${path}`;
  return `${APP_BASE_PATH}${appPath}`;
}

export function getAppRoute(): string {
  const pathname = window.location.pathname;
  const basePath = APP_BASE_PATH;
  const appPath =
    basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))
      ? pathname.slice(basePath.length) || '/'
      : pathname;

  return appPath + window.location.search;
}
