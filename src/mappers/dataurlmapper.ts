import { AbsoluteUrlMapper } from './mapper';

export const dataUrlMapper: AbsoluteUrlMapper = {
    map(_fileName: string, imagePath: string) {
        let absoluteImagePath: string | undefined;
        if (imagePath.indexOf('data:image') === 0) {
            absoluteImagePath = imagePath;
        }
        return absoluteImagePath;
    },
    refreshConfig() {},
};
