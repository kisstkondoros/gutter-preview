import * as path from 'path';

import { AbsoluteUrlMapper } from './mapper';
import { ImageCache } from '../util/imagecache';
import { isFile } from '../util/fileutil';

export const simpleUrlMapper: AbsoluteUrlMapper = {
    map(_fileName: string, imagePath: string) {
        let absoluteImagePath: string | undefined;
        if (imagePath.indexOf('http') == 0) {
            absoluteImagePath = imagePath;
        } else if (imagePath.indexOf('//') == 0) {
            absoluteImagePath = 'http:' + imagePath;
        } else if (path.isAbsolute(imagePath)) {
            if (ImageCache.has(imagePath) || isFile(imagePath)) {
                absoluteImagePath = imagePath;
            }
        }
        return absoluteImagePath;
    },
    refreshConfig() {},
};
