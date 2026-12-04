import { registerAuthTools } from "./auth.js";
import { registerPermissionTools } from "./permission.js";
export function registerTools(server) {
    registerAuthTools(server);
    registerPermissionTools(server);
}
//# sourceMappingURL=index.js.map