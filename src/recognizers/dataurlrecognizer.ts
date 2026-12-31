import { ImagePathRecognizer, UrlMatch } from './recognizer';

const DATA_URL_REGEX = /(?:url\(\s*)?(['"`])(data:image.*?)\1/gi;

const escapeURIContent = (content: string): string => {
    const commaIndex = content.indexOf(',');
    if (commaIndex === -1 || !/[\s"']/.test(content)) {
        return content;
    }
    return content.slice(0, commaIndex + 1) + encodeURIComponent(content.slice(commaIndex + 1));
};

export const dataUrlRecognizer: ImagePathRecognizer = {
    recognize: (lineIndex: number, line: string): UrlMatch[] => {
        if (!line.includes('data:image')) {
            return [];
        }

        const results: UrlMatch[] = [];
        for (const match of line.matchAll(DATA_URL_REGEX)) {
            const [fullMatch, , imagePath] = match;
            // Closing quote is the last char of fullMatch, so imagePath ends at fullMatch.length - 1
            const start = (match.index ?? 0) + fullMatch.length - 1 - imagePath.length;

            results.push({
                url: escapeURIContent(imagePath),
                lineIndex,
                start,
                end: start + imagePath.length,
            });
        }

        return results;
    },
};
