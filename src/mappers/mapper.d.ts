export interface AbsoluteUrlMapper {
    map(fileName: string, imagePath: string, additionalMetadata: { relativeImageDir?: string }): string | undefined;
    refreshConfig(
        workspaceFolder: string | undefined,
        sourcefolders: string[],
        paths: { [alias: string]: string | string[] },
    ): void;
}
