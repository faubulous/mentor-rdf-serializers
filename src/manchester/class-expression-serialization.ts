import type { ManchesterSyntaxToken } from '@faubulous/mentor-rdf-parsers';

/**
 * A class expression or data range written in the Manchester syntax: the text, and its tokens as
 * they are highlighted, names with the IRIs they stand for.
 */
export interface ClassExpressionSerialization {
    /**
     * The text.
     */
    text: string;

    /**
     * The tokens of the text, in order.
     */
    tokens: ManchesterSyntaxToken[];
}
