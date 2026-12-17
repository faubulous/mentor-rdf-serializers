import type { Literal } from '@rdfjs/types';
import type { ManchesterNamePosition } from './manchester-name-position.js';

/**
 * A named entity in a class expression.
 */
export interface NameNode {
    type: 'name';
    iri: string;
    position: ManchesterNamePosition;
}

/**
 * A literal in a class expression.
 */
export interface LiteralNode {
    type: 'literal';
    literal: Literal;
}

/**
 * An intersection or union.
 */
export interface BooleanNode {
    type: 'and' | 'or';
    operands: ExpressionNode[];
}

/**
 * A complement.
 */
export interface ComplementNode {
    type: 'not';
    operand: ExpressionNode;
}

/**
 * An enumeration of individuals or literals.
 */
export interface OneOfNode {
    type: 'oneOf';
    items: (NameNode | LiteralNode)[];
}

/**
 * A datatype restricted by facets, each by the keyword it is written with.
 */
export interface FacetsNode {
    type: 'facets';
    datatype: NameNode;
    facets: { keyword: string; value: LiteralNode }[];
}

/**
 * A restriction on a property or its inverse.
 */
export interface RestrictionNode {
    type: 'restriction';
    property: NameNode;
    inverse: boolean;
    quantifier: 'some' | 'only' | 'value' | 'Self' | 'min' | 'max' | 'exactly';
    cardinality?: string;
    filler?: ExpressionNode;
}

/**
 * A class expression or data range as it is written in the Manchester syntax, read from the RDF
 * statements of its blank nodes.
 */
export type ExpressionNode = NameNode | LiteralNode | BooleanNode | ComplementNode | OneOfNode | FacetsNode | RestrictionNode;
