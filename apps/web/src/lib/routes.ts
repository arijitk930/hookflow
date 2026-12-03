/** Page addresses in one place, so moving a screen means changing one line. */
export const routes = {
  home: "/",
  login: "/login",
  register: "/register",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  dashboard: "/dashboard",
  endpoints: "/dashboard/endpoints",
  events: "/dashboard/events",
  event: (id: string) => `/dashboard/events/${id}`,
  deliveries: "/dashboard/deliveries",
  delivery: (id: string) => `/dashboard/deliveries/${id}`,
  settings: "/dashboard/settings",
} as const;
