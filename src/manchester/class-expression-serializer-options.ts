import type { ManchesterNamePosition } from './manchester-name-position.js';

/**
 * Options of a serializer of class expressions in the Manchester syntax.
 */
export interface ClassExpressionSerializerOptions {
    /**
     * Prefix mappings for writing IRIs as prefixed names, prefix name to namespace IRI, where no
     * `nameOf` is given.
     */
    prefixes?: Record<string, string>;

    /**
     * Name an entity, such as by its label; the name is written as it is returned, so a label that
     * is not a simple name has to be quoted (see `ManchesterClassExpressionSerializer.quoteName`).
     * Defaults to the prefixed name, or the IRI in angle brackets.
     * @param iri The IRI of the entity.
     * @param position The place the name takes.
     * @returns The name as it is written.
     */
    nameOf?(iri: string, position: ManchesterNamePosition): string;
}
