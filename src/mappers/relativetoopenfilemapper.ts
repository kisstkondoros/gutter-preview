import * as path from 'path';

import { AbsoluteUrlMapper } from './mapper';
import { ImageCache } from '../util/imagecache';
import { isFile } from '../util/fileutil';

export const relativeToOpenFileUrlMapper: AbsoluteUrlMapper = {
    map(fileName: string, imagePath: string, additionalMetadata?: { relativeImageDir?: string }) {
        let absoluteImagePath: string | undefined;
        const pathName = path.normalize(imagePath);
        if (pathName) {
            let testImagePath = path.join(fileName, '..', additionalMetadata?.relativeImageDir || '', pathName);
            if (ImageCache.has(testImagePath) || isFile(testImagePath)) {
                absoluteImagePath = testImagePath;
            }
        }
        return absoluteImagePath;
    },
    refreshConfig() {},
};
