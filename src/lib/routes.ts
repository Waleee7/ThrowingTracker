// Routes that belong to the app itself (header, tabs, onboarding gate, launch
// splash). Everything else — /privacy, /terms, the 404 page — renders bare so a
// stranger can read it without setting up a profile first.
export const APP_ROUTES = ['/', '/log', '/coach', '/technique', '/progress', '/history', '/profile'];

export const isAppRoute = (pathname: string): boolean => APP_ROUTES.includes(pathname);
