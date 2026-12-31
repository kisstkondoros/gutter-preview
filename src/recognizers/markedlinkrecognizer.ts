import { ImagePathRecognizer, UrlMatch } from './recognizer';

const pattern: RegExp = /(\[[^\]\r\n]*\])\(\s*([^)\s"]+)\s*(?:"[^"]*")?\)/gi;

export const markedLinkRecognizer: ImagePathRecognizer = {
    recognize: (lineIndex: number, line: string): UrlMatch[] => {
        let match: RegExpExecArray | null;
        const result = [];
        while ((match = pattern.exec(line))) {
            if (match.length > 0) {
                const imagePath = match[2].trim();
                const matchIndex = match.index + match[1].length + 1;
                result.push({
                    url: decodeURIComponent(imagePath),
                    lineIndex,
                    start: matchIndex,
                    end: matchIndex + imagePath.length,
                });
                result.push({
                    url: imagePath,
                    lineIndex,
                    start: matchIndex,
                    end: matchIndex + imagePath.length,
                });
            }
        }
        return result;
    },
};
