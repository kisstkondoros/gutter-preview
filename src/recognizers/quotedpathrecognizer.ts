import { ImagePathRecognizer, UrlMatch } from './recognizer';
import { acceptedExtensions } from '../util/acceptedExtensions';

const extensionAlternation = `(?:${acceptedExtensions
    .map((ext) => ext.replace('.', '\\.'))
    .join('|')})`;

const buildHtmlAttrPattern = () =>
    new RegExp(
        String.raw`\b(?:src|href)\s*=\s*(["'])([^"']*?${extensionAlternation}(?:\?[^"']*)?)\1`,
        'ig',
    );

const buildCssUrlPattern = () =>
    new RegExp(
        String.raw`url\(\s*(["']?)([^"')]*?${extensionAlternation}(?:\?[^"')]*?)?)\1\s*\)`,
        'ig',
    );

const buildGenericQuotedPattern = () =>
    new RegExp(
        String.raw`(["'])([^"']*?${extensionAlternation}(?:\?[^"']*)?)\1`,
        'ig',
    );

export const quotedPathRecognizer: ImagePathRecognizer = {
    recognize: (lineIndex: number, line: string): UrlMatch[] => {
        const results: UrlMatch[] = [];
        const seen = new Set<string>();
        const patterns = [buildHtmlAttrPattern(), buildCssUrlPattern(), buildGenericQuotedPattern()];

        for (const pattern of patterns) {
            let match: RegExpExecArray | null;
            while ((match = pattern.exec(line))) {
                if (match.length > 2) {
                    const fullMatch = match[0];
                    const captured = match[2];
                    const relativeIndexInFull = fullMatch.indexOf(captured);
                    const start = match.index + relativeIndexInFull;
                    const end = start + captured.length;
                    const key = `${start}:${end}:${captured}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        results.push({ url: captured, lineIndex, start, end });
                    }
                }
            }
        }

        return results;
    },
};


