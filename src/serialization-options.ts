import { QuadSortingStrategy, QuadComparator } from "./quad-sorting-strategy.js";

/**
 * Configuration options for serializers.
 */
export interface SerializationOptions {
    /**
     * The base IRI for relative IRI resolution.
     */
    baseIri?: string;

    /**
     * Prefix mappings for compact IRI serialization.
     * Maps prefix names to namespace IRIs.
     */
    prefixes?: Record<string, string>;

    /**
     * Indentation string (default: '  ' for 2 spaces).
     */
    indent?: string;

    /**
     * Line ending string (default: '\n').
     */
    lineEnd?: string;

    /**
     * Whether to use pretty printing with indentation and line breaks.
     * Default: true
     */
    prettyPrint?: boolean;

    /**
     * Whether to insert a space before statement punctuation (`;`, `,`, `.`)
     * and directive terminators. When false, punctuation hugs the preceding
     * token (e.g. `ex:s ex:p ex:o;`).
     * Default: true
     */
    spaceBeforePunctuation?: boolean;

    /**
     * Sorting option for quads.
     */
    sort?: SortingOption;

    /**
     * Whether to group statements by subject (Turtle/TriG style).
     * Default: true for Turtle/TriG, false for N-Triples/N-Quads
     */
    groupBySubject?: boolean;

    /**
     * Whether to use the 'a' shorthand for rdf:type.
     * Default: true for Turtle/TriG/N3, false for N-Triples/N-Quads
     */
    useRdfTypeShorthand?: boolean;

    /**
     * The spellings to write language tags in, by their lower case form, such as the spellings a
     * document already uses (see `getLanguageTagSpellings`). RDF/JS terms hold language tags in
     * lower case; a tag without a spelling is written that way.
     */
    languageTags?: Record<string, string>;

    /**
     * Maximum line width before wrapping (0 = no wrapping).
     * Default: 0
     */
    maxLineWidth?: number;

    /**
     * Whether to align predicates in columns.
     * Default: false
     */
    alignPredicates?: boolean;

    /**
     * Whether to align objects in columns (requires alignPredicates).
     * Default: false
     */
    alignObjects?: boolean;

    /**
     * Blank node formatting style.
     * Default: 'auto'
     */
    blankNodeStyle?: BlankNodeStyle;

    /**
     * Object list formatting style.
     * Default: 'auto'
     */
    objectListStyle?: ObjectListStyle;

    /**
     * Predicate list formatting style.
     * Default: 'first-same-line'
     */
    predicateListStyle?: PredicateListStyle;

    /**
     * Whether to insert blank lines between subjects.
     * Default: true
     */
    blankLinesBetweenSubjects?: boolean;

    /**
     * Controls the style used for prefix and base directives.
     * - `'turtle'`: Turtle-style (`@prefix ex: <…> .` / `@base <…> .`)
     * - `'sparql-lowercase'`: SPARQL-style lowercase (`prefix ex: <…>` / `base <…>`)
     * - `'sparql-uppercase'`: SPARQL-style uppercase (`PREFIX ex: <…>` / `BASE <…>`)
     * Default: `'sparql-uppercase'`
     */
    directiveStyle?: 'turtle' | 'sparql-lowercase' | 'sparql-uppercase';

    /**
     * Whether to emit `PREFIX`/`BASE` directives in serializer output.
     * Default: true.
     */
    emitDirectives?: boolean;

    /**
     * Custom blank node ID generator.
     * If provided, this function will be called to generate IDs for new blank nodes.
     */
    blankNodeIdGenerator?: (counter: number) => string;

    /**
     * Whether to serialize single-use blank nodes as local property lists
     * (`[ ... ]`) when pretty printing.
     *
     * This applies only when `prettyPrint` is `true`.
     * Default: true
     */
    inlineSingleUseBlankNodes?: boolean;

    /**
     * Whether to serialize well-formed RDF lists (rdf:first/rdf:rest/rdf:nil
     * chains) using collection syntax (`( ... )`) when pretty printing.
     * Malformed, shared or otherwise ambiguous lists fall back to blank node
     * serialization so that no triples are ever dropped.
     *
     * This applies only when `prettyPrint` is `true`.
     * Default: true
     */
    inlineCollections?: boolean;

    /**
     * Whether to rename all blank nodes in first-appearance order using the
     * `blankNodeIdGenerator` before serializing. Useful for exports where
     * source blank node labels carry parser-internal prefixes (e.g.
     * `_:13xf400_b0`) that would otherwise leak into the output.
     * Default: false
     */
    relabelBlankNodes?: boolean;

    /**
     * Formatters only: whether to verify that the formatted text reads to the same content (the quads
     * of an RDF document, the syntax graph of a SPARQL query) and keeps every comment. When it does
     * not, or when the content of the document cannot be read, the input is returned unchanged with a
     * warning. Costs about one more read of the document. Templates are only checked for syntax errors.
     * Default: false
     */
    verifyRoundTrip?: boolean;
}

/**
 * Types of sorting methods for serializers.
 */
export type SortingOption = boolean | QuadSortingStrategy | QuadComparator;

/**
 * Blank node formatting style.
 * - 'labeled': Always use labeled syntax `_:b0`
 * - 'inline': Use inline property list syntax `[ prop value ]` where possible
 * - 'auto': Use inline for anonymous blank nodes, labeled for referenced ones
 */
export type BlankNodeStyle = 'labeled' | 'inline' | 'auto';

/**
 * Object list formatting style.
 * - 'single-line': Objects on same line separated by commas
 * - 'multi-line': Each object on its own line
 * - 'auto': Single-line if fits within maxLineWidth, else multi-line
 */
export type ObjectListStyle = 'single-line' | 'multi-line' | 'auto';

/**
 * Predicate list formatting style.
 * - 'single-line': All predicates on same line (compact)
 * - 'multi-line': Each predicate on its own line
 * - 'first-same-line': First predicate on subject line, rest indented
 */
export type PredicateListStyle = 'single-line' | 'multi-line' | 'first-same-line';

/**
 * Default serializer options.
 */
export const DEFAULT_OPTIONS: Required<SerializationOptions> = {
    alignObjects: false,
    alignPredicates: false,
    baseIri: '',
    blankLinesBetweenSubjects: true,
    blankNodeStyle: 'auto',
    directiveStyle: 'sparql-uppercase',
    emitDirectives: true,
    groupBySubject: true,
    indent: '  ',
    lineEnd: '\n',
    maxLineWidth: 0,
    objectListStyle: 'auto',
    predicateListStyle: 'first-same-line',
    prefixes: {},
    prettyPrint: true,
    spaceBeforePunctuation: true,
    sort: false,
    useRdfTypeShorthand: true,
    blankNodeIdGenerator: (counter: number) => `b${counter}`,
    inlineSingleUseBlankNodes: true,
    inlineCollections: true,
    relabelBlankNodes: false,
    languageTags: {},
    verifyRoundTrip: false,
};