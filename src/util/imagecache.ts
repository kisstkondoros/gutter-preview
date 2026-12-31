import { URI } from 'vscode-uri';
import * as tmp from 'tmp';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import * as mime from 'mime-types';

import { copyFile } from './fileutil';
import { replaceCurrentColorInFileContent } from './currentColorHelper';
import type { FSWatcher } from 'node:fs';

tmp.setGracefulCleanup();

type StoredImage = { imagePath: string; dispose: VoidFunction };

let imageCache: Map<string, Thenable<StoredImage>> = new Map();
let currentColor: string;
let storagePath: string;

async function downloadImage(absoluteImagePath: string) {
    const MAX_SIZE = 20 * 1024 * 1024; // 20 MB
    const controller = new AbortController();

    const resp = await fetch(new URL(absoluteImagePath).toString(), {
        signal: controller.signal,
    });

    if (!resp.ok) {
        throw new Error(resp.statusText || `HTTP error ${resp.status}`);
    }

    if (!resp.body) {
        throw new Error('Response body is empty');
    }

    // Fast-fail if Content-Length header already exceeds 20 MB
    const contentLength = resp.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_SIZE) {
        controller.abort();
        throw new Error(`Image size (${contentLength} bytes) exceeds 20 MB limit`);
    }

    // Track downloaded bytes and abort if limit is crossed mid-stream
    let downloadedBytes = 0;
    const sizeLimiter = new Transform({
        transform(chunk, _encoding, callback) {
            downloadedBytes += chunk.length;
            if (downloadedBytes > MAX_SIZE) {
                controller.abort();
                callback(new Error('Response exceeded 20 MB limit'));
                return;
            }
            callback(null, chunk);
        },
    });

    const ext = mime.extension(resp.headers.get('content-type') || 'png');
    const tempFile = tmp.fileSync({
        tmpdir: storagePath,
        postfix: '.' + ext,
    });
    const targetPath = tempFile.name;
    try {
        await pipeline(resp.body, sizeLimiter, fs.createWriteStream(targetPath));
        return targetPath;
    } catch (err) {
        // Clean up partially written file if the download aborts or fails
        await fs.promises.rm(targetPath, { force: true });
        throw err;
    }
}

export const ImageCache = {
    configure: (clientStoragePath: string) => {
        storagePath = clientStoragePath;
    },
    setCurrentColor: (color: string) => {
        if (currentColor != color) {
            currentColor = color;
            imageCache.clear();
        }
    },
    delete: (key: string) => {
        const image = imageCache.get(key);
        if (image) {
            void image.then((image) => {
                image.dispose();
                fs.unlink(image.imagePath, () => {});
            });
        }
        imageCache.delete(key);
    },
    set: (key: string, value: Thenable<StoredImage>) => {
        imageCache.delete(key);
        imageCache.set(key, value);
    },
    get: (key: string) => {
        return imageCache.get(key);
    },
    has: (key: string) => {
        return imageCache.has(key);
    },
    store: (absoluteImagePath: string): Thenable<StoredImage> => {
        const currentColorForClojure: string = currentColor;
        const existing = ImageCache.get(absoluteImagePath);
        if (existing) {
            return existing;
        } else {
            try {
                const absoluteImageUrl =
                    absoluteImagePath.startsWith('http://') || absoluteImagePath.startsWith('https://')
                        ? URI.parse(absoluteImagePath)
                        : URI.file(absoluteImagePath);
                if (!fs.existsSync(storagePath)) {
                    fs.mkdirSync(storagePath);
                }
                const promise = new Promise<StoredImage>((resolve, reject) => {
                    if (absoluteImageUrl.scheme && absoluteImageUrl.scheme.startsWith('http')) {
                        try {
                            const download = downloadImage(absoluteImagePath);
                            resolve(
                                download.then((imagePath) => {
                                    return {
                                        dispose: () => {},
                                        imagePath,
                                    };
                                }),
                            );
                        } catch (error) {
                            reject(error);
                        }
                    } else {
                        const tempFile = tmp.fileSync({
                            tmpdir: storagePath,
                            postfix: absoluteImageUrl.path ? path.parse(absoluteImageUrl.path).ext : '.png',
                        });
                        const filePath = tempFile.name;
                        let handle: FSWatcher | null = null;
                        try {
                            handle = fs.watch(absoluteImagePath, function fileChangeListener() {
                                handle?.close();
                                fs.unlink(filePath, () => {});
                                ImageCache.delete(absoluteImagePath);
                            });
                        } catch {}
                        copyFile(absoluteImagePath, filePath, (err) => {
                            if (!err) {
                                resolve({
                                    imagePath: filePath,
                                    dispose: () => {
                                        handle?.close();
                                    },
                                });
                            } else {
                                reject(err);
                            }
                        });
                    }
                });
                const injected = promise.then(async (p) => {
                    await replaceCurrentColorInFileContent(p.imagePath, currentColorForClojure);
                    return p;
                });
                ImageCache.set(absoluteImagePath, injected);
                return injected;
            } catch (error) {
                return Promise.reject(error);
            }
        }
    },

    cleanup: () => {
        imageCache.forEach((value) => {
            value.then((image) => {
                image.dispose();
                fs.unlink(image.imagePath, () => {});
            });
        });
        imageCache.clear();
    },
};
