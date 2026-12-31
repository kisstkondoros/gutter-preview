import * as path from 'path';
import { loadConfig } from './util/ts-config-loader';

import {
    ServerOptions,
    TransportKind,
    Message,
    LanguageClientOptions,
    LanguageClient,
    CloseAction,
    ErrorAction,
} from 'vscode-languageclient/node';
import {
    ExtensionContext,
    window,
    workspace,
    TextDocument,
    CancellationToken,
    commands,
    Position,
    Uri,
    Location,
    LocationLink,
    OutputChannel,
} from 'vscode';
import { ImageInfoResponse, GutterPreviewImageRequestType } from './common/protocol';
import { imageDecorator } from './decorator';
import { getConfiguredProperty } from './util/configuration';

const pathCache: Record<string, { [name: string]: string | string[] }> = {};

const loadPathsFromTSConfig = (
    workspaceFolder: string,
    currentFileFolder: string,
): { [name: string]: string | string[] } => {
    if (pathCache[currentFileFolder]) {
        return pathCache[currentFileFolder];
    }
    const paths: { [name: string]: string | string[] } = {};
    const configResult = loadConfig(currentFileFolder);

    if (configResult.resultType == 'success') {
        const tsConfigPaths = configResult.paths || {};
        const baseUrl: string = path.resolve(workspaceFolder, configResult.absoluteBaseUrl);
        Object.keys(tsConfigPaths).forEach((alias) => {
            let mapping = tsConfigPaths[alias];
            const lastIndexOfSlash = alias.lastIndexOf('/');
            let aliasWithoutWildcard = alias;
            if (lastIndexOfSlash > 0) {
                aliasWithoutWildcard = alias.substring(0, lastIndexOfSlash);
            }
            if (aliasWithoutWildcard == '*') {
                aliasWithoutWildcard = '';
            }
            if (!paths[aliasWithoutWildcard]) {
                if (!Array.isArray(mapping)) {
                    mapping = [mapping];
                }
                const resolvedMapping: string[] = [];
                mapping.forEach((element: string) => {
                    if (element.endsWith('*')) {
                        element = element.substring(0, element.length - 1);
                    }
                    resolvedMapping.push(path.resolve(baseUrl, element).replace(/\\/g, '/'));
                });
                paths[aliasWithoutWildcard] = resolvedMapping;
            }
        });
    }

    pathCache[currentFileFolder] = paths;
    return paths;
};

export function activate(context: ExtensionContext) {
    const storageUri = context.storageUri || context.globalStorageUri;
    if (!storageUri || !storageUri.fsPath) {
        throw new Error('The extension "vscode-gutter-preview" can not work without access to the storage!');
    }

    let serverModule = context.asAbsolutePath(path.join('dist', 'server.js'));

    let debugOptions = { execArgv: ['--nolazy', '--inspect=6099'] };

    let serverOptions: ServerOptions = {
        run: { module: serverModule, transport: TransportKind.ipc },
        debug: { module: serverModule, transport: TransportKind.ipc, options: debugOptions },
    };
    var output: OutputChannel | undefined = undefined;

    let clientOptions: LanguageClientOptions = {
        documentSelector: [{ scheme: 'file' }, { scheme: 'untitled' }, { scheme: 'vscode-remote' }],
        initializationOptions: {
            storagePath: storageUri.fsPath,
        },
        errorHandler: {
            error: (_error: Error, message: Message | undefined) => {
                if (!output) {
                    output = window.createOutputChannel('gutter-preview');
                }
                if (message) {
                    output.appendLine(message.jsonrpc);
                }
                return {
                    handled: true,
                    action: ErrorAction.Continue,
                    message:
                        'An error occured while processing a request for the gutter-preview extension. Check the output "gutter-preview" for further details.',
                };
            },

            closed: () => {
                return {
                    action: CloseAction.Restart,
                };
            },
        },
        synchronize: {
            configurationSection: 'gutterpreview',
        },
    };

    let client = new LanguageClient('gutterpreview parser', serverOptions, clientOptions);
    const started = client.start();
    void started.then(() => {
        context.subscriptions.push({ dispose: () => client.dispose() });
    });

    let symbolUpdater = (
        document: TextDocument,
        visibleLines: number[],
        token: CancellationToken,
    ): Promise<ImageInfoResponse> => {
        let paths = getConfiguredProperty(document, 'paths', {});

        const folder = workspace.getWorkspaceFolder(document.uri);

        let workspaceFolder: string | undefined;
        if (folder && folder.uri) {
            workspaceFolder = folder.uri.fsPath;
        }

        if (workspaceFolder && document.uri && document.uri.fsPath) {
            paths = Object.assign(loadPathsFromTSConfig(workspaceFolder, path.dirname(document.uri.fsPath)), paths);
        }

        const getImageInfo = (uri: Uri, visibleLines: number[]): Promise<ImageInfoResponse> => {
            return started.then(() => {
                return client.sendRequest(
                    GutterPreviewImageRequestType,
                    {
                        uri: uri.toString(),
                        visibleLines: visibleLines,
                        fileName: document.fileName,
                        workspaceFolder: workspaceFolder,
                        currentColor: getConfiguredProperty(document, 'currentColorForSVG', ''),
                        additionalSourcefolders: [
                            ...getConfiguredProperty<string[]>(document, 'sourceFolder', []),
                            ...getConfiguredProperty<string[]>(document, 'sourceFolders', []),
                        ],
                        paths: paths,
                    },
                    token,
                );
            });
        };

        const requests: Array<Thenable<ImageInfoResponse>> = [];
        const isReferenceLookupEnabled = getConfiguredProperty(document, 'enableReferenceLookup', false);
        if (isReferenceLookupEnabled) {
            const propertyAccessRegex = /(\.[a-zA-Z_$0-9]+)|(\$[a-zA-Z_$0-9]+)/g;
            for (const lineIndex of visibleLines) {
                var line = document.lineAt(lineIndex).text;
                if (!line) continue;
                if (token.isCancellationRequested) return Promise.reject();
                if (line.length > 20000) {
                    continue;
                }

                let matches;
                while ((matches = propertyAccessRegex.exec(line)) != null) {
                    const position = new Position(
                        lineIndex,
                        matches.index + 1 /* DOT or $ sign */ + 1 /* to be inside the word */,
                    );
                    const range = document.getWordRangeAtPosition(position);
                    if (!range) continue;

                    const pendingDefinitionRequest = commands
                        .executeCommand<(Location | LocationLink)[]>(
                            'vscode.executeDefinitionProvider',
                            document.uri,
                            position,
                        )
                        .then((definitions) => {
                            if (token.isCancellationRequested) return Promise.reject();
                            const pendingRequests = definitions.map((definition) => {
                                if (definition) {
                                    const uri = (definition as Location).uri || (definition as LocationLink).targetUri;
                                    const definitionRange =
                                        (definition as Location).range || (definition as LocationLink).targetRange;
                                    if (definitionRange && definitionRange.isSingleLine) {
                                        return workspace.openTextDocument(uri).then(() => {
                                            if (token.isCancellationRequested) return Promise.reject();
                                            return getImageInfo(uri, [definitionRange.start.line]).then((response) => {
                                                response.images.forEach((p) => (p.range = range));
                                                return response;
                                            });
                                        });
                                    }
                                }
                            });
                            return Promise.all(
                                pendingRequests.filter((r): r is Promise<ImageInfoResponse> => !!r),
                            ).then((responses) => {
                                return {
                                    images: responses
                                        .map((response) => response.images)
                                        .reduce((prev, curr) => prev.concat(...curr), []),
                                } as ImageInfoResponse;
                            });
                        });
                    requests.push(pendingDefinitionRequest);
                }
            }
        }

        requests.push(getImageInfo(document.uri, visibleLines));
        return Promise.all(requests)
            .then((responses) => {
                return {
                    images: responses
                        .map((response) => response.images)
                        .reduce((prev, curr) => prev.concat(...curr), []),
                };
            })
            .catch((e) => {
                console.warn(
                    'Connection was not yet ready when requesting image previews or an unexpected error occured.',
                );
                console.warn(e);
                return {
                    images: [],
                };
            });
    };

    imageDecorator(symbolUpdater, context, client);
}
