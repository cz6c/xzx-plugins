import { getAuthStatus, login } from "../api/auth.js";

const state = await login({ force: true });
const status = getAuthStatus();
console.log(
  JSON.stringify(
    {
      loggedIn: Boolean(state.token),
      mobile: state.mobile,
      name: state.name,
      userId: state.userId,
      loginType: status.loginType,
      accountConfigured: status.accountConfigured,
      apiBaseUrl: status.apiBaseUrl,
    },
    null,
    2,
  ),
);
