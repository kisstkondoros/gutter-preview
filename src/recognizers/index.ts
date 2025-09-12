import { ImagePathRecognizer } from './recognizer';
import { linkRecognizer } from './linkrecognizer';
import { localLinkRecognizer } from './locallinkrecognizer';
import { dataUrlRecognizer } from './dataurlrecognizer';
import { siblingRecognizer } from './siblingrecognizer';
import { markedLinkRecognizer } from './markedlinkrecognizer';
import { quotedPathRecognizer } from './quotedpathrecognizer';

export const recognizers: ImagePathRecognizer[] = [
    markedLinkRecognizer,
    dataUrlRecognizer,
    quotedPathRecognizer,
    linkRecognizer,
    localLinkRecognizer,
    siblingRecognizer,
];
