import { type TornaProjectMeta } from "../config.js";
export interface ModuleVO {
    id: string;
    name: string;
    type?: number;
    projectId?: string;
}
export interface DocParamDTO {
    id?: string;
    parentId?: string;
    name?: string;
    type?: string;
    required?: string | number;
    maxLength?: string;
    example?: string;
    description?: string;
    children?: DocParamDTO[];
}
export interface DocInfoDTO {
    id: string;
    moduleId?: string;
    name?: string;
    url?: string;
    httpMethod?: string;
    contentType?: string;
    description?: string;
    author?: string;
    isFolder?: number;
    isShow?: number;
    parentId?: string;
    orderIndex?: number;
    type?: number;
    requestExample?: string;
    responseExample?: string;
    headerParams?: DocParamDTO[];
    pathParams?: DocParamDTO[];
    queryParams?: DocParamDTO[];
    requestParams?: DocParamDTO[];
    responseParams?: DocParamDTO[];
    errorCodeParams?: DocParamDTO[];
}
export declare function listProjects(): TornaProjectMeta[];
export declare function findProject(system?: string, projectId?: string): TornaProjectMeta;
export declare function isLoggedIn(): Promise<boolean>;
export declare function logoutLocal(): void;
export declare function currentAccount(): string;
export declare function listModules(projectId: string): Promise<ModuleVO[]>;
export declare function listModuleDocs(moduleId: string): Promise<DocInfoDTO[]>;
export declare function getDocDetail(docId: string): Promise<DocInfoDTO>;
export declare function getModuleByDocId(docId: string): Promise<ModuleVO | null>;
/** 由模块文档列表构建 folderId → 文件夹名（含父链路径） */
export declare function buildFolderPaths(docs: DocInfoDTO[]): Map<string, string>;
export interface ApiCandidate {
    docId: string;
    module: string;
    folder: string;
    name: string;
    method: string;
    url: string;
}
export interface SearchApisInput {
    system?: string;
    projectId?: string;
    query: string;
    moduleName?: string;
    method?: string;
}
export interface SearchApisOutput {
    system: string;
    name: string;
    projectId: string;
    docUrl: string;
    matched: number;
    items: ApiCandidate[];
    detail?: ApiDetailOutput;
    hint: string;
}
export interface ApiDetailOutput {
    docId: string;
    module: string;
    folder: string;
    name: string;
    method: string;
    url: string;
    contentType?: string;
    author?: string;
    description?: string;
    headerParams: MappedParam[];
    pathParams: MappedParam[];
    queryParams: MappedParam[];
    requestParams: MappedParam[];
    responseParams: MappedParam[];
    errorCodeParams: MappedParam[];
    requestExample: string | null;
    responseExample: string | null;
}
export interface MappedParam {
    path: string;
    name: string;
    type: string;
    required: string;
    maxLength: string;
    example: string;
    description: string;
    children: MappedParam[];
}
export declare function mapDetail(docId: string): Promise<ApiDetailOutput>;
export declare function searchApis(input: SearchApisInput): Promise<SearchApisOutput>;
//# sourceMappingURL=torna.d.ts.map