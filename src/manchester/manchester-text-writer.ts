import type { ManchesterSyntaxToken } from '@faubulous/mentor-rdf-parsers';
import type { ClassExpressionSerialization } from './class-expression-serialization.js';

/**
 * Writes a Manchester text token by token, recording the range and kind of each token.
 */
export class ManchesterTextWriter {
    private _text = '';

    private readonly _tokens: ManchesterSyntaxToken[] = [];

    /**
     * Write a token, after a space unless it is the first or `separate` is false.
     * @param text The text of the token.
     * @param kind How it is highlighted.
     * @param iri The IRI a name stands for.
     * @param separate Whether a space separates it from the token before.
     */
    write(text: string, kind: ManchesterSyntaxToken['kind'], iri?: string, separate = true): void {
        if (separate && this._text.length > 0 && !this._text.endsWith('(') && !this._text.endsWith('{') && !this._text.endsWith('[')) {
            this._text += ' ';
        }

        const start = this._text.length;

        this._text += text;
        this._tokens.push(iri === undefined ? { range: { start, end: this._text.length }, kind } : { range: { start, end: this._text.length }, kind, iri });
    }

    /**
     * Write punctuation that closes a group or separates items, directly after the token before.
     * @param text The punctuation.
     */
    close(text: string): void {
        this.write(text, 'punctuation', undefined, false);
    }

    /**
     * The text written, with its tokens.
     * @returns The serialization.
     */
    toSerialization(): ClassExpressionSerialization {
        return { text: this._text, tokens: [...this._tokens] };
    }
}
