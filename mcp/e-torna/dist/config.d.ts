/** MCP 启动时 cwd 可能不是包根目录，固定以本包根目录为准 */
export declare const projectRoot: string;
export declare function loadDotEnv(): void;
export interface TornaProjectMeta {
    /** system 标识（工具入参用） */
    system: string;
    /** 项目中文名 */
    name: string;
    /** Torna 项目 hash id */
    projectId: string;
    /** 项目文档入口 */
    docUrl: string;
}
/** 用户约定的系统 → projectId 映射（可用 TORNA_PROJECTS JSON 覆盖/追加） */
export declare const DEFAULT_PROJECTS: TornaProjectMeta[];
export interface TornaConfig {
    name: string;
    version: string;
    baseUrl: string;
    timeoutMs: number;
    account: string;
    password: string;
    /** 浏览器复制的 X-Token，配置后跳过账号登录 */
    token: string;
}
/** 登录失败/失效时重新读 .env，避免 MCP 工作目录变化导致读不到账号 */
export declare function refreshEnv(): TornaConfig;
export declare function readProjects(): TornaProjectMeta[];
export declare const config: TornaConfig;
//# sourceMappingURL=config.d.ts.map