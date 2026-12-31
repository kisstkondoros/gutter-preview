import { ImagePathRecognizer, UrlMatch } from './recognizer';
import { acceptedExtensions } from '../util/acceptedExtensions';

const validChar = '[^\\0\\s!$`&*()\\[\\]+\'":;\\\\]';
const extGroup = acceptedExtensions.map((ext) => `\\${ext}`).join('|');
const pattern = new RegExp(`(${validChar}+(?:${extGroup}))`, 'ig');

export const siblingRecognizer: ImagePathRecognizer = {
    recognize: (lineIndex: number, line: string): UrlMatch[] => {
        let match: RegExpExecArray | null;
        const result = [];
        while ((match = pattern.exec(line))) {
            if (match.length > 0) {
                const imagePath = match[0];
                result.push({
                    url: imagePath,
                    lineIndex,
                    start: match.index,
                    end: match.index + imagePath.length,
                });
            }
        }
        return result;
    },
};
