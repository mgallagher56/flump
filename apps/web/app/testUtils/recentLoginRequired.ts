import { BackendError } from "~/services/backend-error";

export const recentLoginRequired = (): BackendError =>
  Object.assign(new BackendError("client", "/ai-data-access", 403), {
    code: "recent_login_required",
  });
