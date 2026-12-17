import { MANCHESTER_FACETS, ManchesterVocabulary as V } from '@faubulous/mentor-rdf-parsers';
import type { BlankNode, Literal, Quad, Quad_Object, Term } from '@rdfjs/types';
import type { ExpressionNode, FacetsNode, LiteralNode, NameNode, OneOfNode, RestrictionNode } from './class-expression-tree.js';
import type { ManchesterNamePosition } from './manchester-name-position.js';

/**
 * Looks up the statements about a blank node.
 */
export type StatementLookup = (node: BlankNode) => readonly Quad[];

/**
 * Whether an expression is a class expression or a data range.
 */
type Sort = 'class' | 'data';

/**
 * The facet keywords of the Manchester syntax, by the IRI of the facet.
 */
const FACET_KEYWORDS: ReadonlyMap<string, string> = new Map(Object.entries(MANCHESTER_FACETS).map(([keyword, iri]) => [iri, keyword]));

/**
 * The quantifiers of the restrictions with a filler or value, by their predicate.
 */
const VALUE_QUANTIFIERS: ReadonlyMap<string, RestrictionNode['quantifier']> = new Map([
    [V.owlSomeValuesFrom, 'some'],
    [V.owlAllValuesFrom, 'only'],
    [V.owlHasValue, 'value']
]);

/**
 * The quantifiers of the unqualified cardinality restrictions, by their predicate.
 */
const CARDINALITY_QUANTIFIERS: ReadonlyMap<string, RestrictionNode['quantifier']> = new Map([
    [V.owlMinCardinality, 'min'],
    [V.owlMaxCardinality, 'max'],
    [V.owlCardinality, 'exactly']
]);

/**
 * The quantifiers of the qualified cardinality restrictions, by their predicate.
 */
const QUALIFIED_CARDINALITY_QUANTIFIERS: ReadonlyMap<string, RestrictionNode['quantifier']> = new Map([
    [V.owlMinQualifiedCardinality, 'min'],
    [V.owlMaxQualifiedCardinality, 'max'],
    [V.owlQualifiedCardinality, 'exactly']
]);

/**
 * The datatypes of the number of a cardinality restriction.
 */
const CARDINALITY_DATATYPES: ReadonlySet<string> = new Set([V.xsdNonNegativeInteger, V.xsdInteger]);

/**
 * The statements about a blank node, as the one object of each predicate besides its type.
 */
interface NodeStatements {
    types: string[];
    objects: Map<string, Quad_Object>;
}

/**
 * Reads the RDF statements of a class expression or data range into the tree it is written as in
 * the Manchester syntax, by the OWL 2 mapping to RDF graphs. A term that is no well-formed
 * expression reads as `undefined`: a blank node with statements the mapping does not give it,
 * with a predicate stated twice, of a type that does not fit, held twice or in a cycle, or a list
 * that is not well-formed. The type statements the mapping gives are not required.
 */
export class ClassExpressionTreeReader {
    private readonly _visited = new Set<string>();

    /**
     * @param _statementsOf Looks up the statements about a blank node.
     */
    constructor(private readonly _statementsOf: StatementLookup) {
    }

    /**
     * Read an expression.
     * @param term The term of the expression.
     * @param sort Whether a class expression or a data range is expected.
     * @returns The tree, or `undefined` where the term is no well-formed expression.
     */
    read(term: Term, sort: Sort): ExpressionNode | undefined {
        if (term.termType === 'NamedNode') {
            return this._name(term.value, sort === 'class' ? 'class' : 'datatype');
        }

        if (term.termType !== 'BlankNode') {
            return undefined;
        }

        const statements = this._statementsAbout(term);

        if (!statements) {
            return undefined;
        }

        return this._composite(statements, sort);
    }

    /**
     * Read the expression a blank node stands for, by its predicates.
     * @param statements The statements about the node.
     * @param sort Whether a class expression or a data range is expected where the node does not tell.
     * @returns The tree, or `undefined` where the node is no well-formed expression.
     */
    private _composite(statements: NodeStatements, sort: Sort): ExpressionNode | undefined {
        const { objects } = statements;
        const keys = [...objects.keys()];

        if (objects.has(V.owlOnProperty)) {
            return this._fits(statements, [V.owlRestriction]) ? this._restriction(objects) : undefined;
        }

        if (keys.length === 2 && objects.has(V.owlOnDatatype) && objects.has(V.owlWithRestrictions)) {
            return this._fits(statements, [V.rdfsDatatype]) ? this._facets(objects) : undefined;
        }

        if (keys.length !== 1) {
            return undefined;
        }

        const ownSort = statements.types.includes(V.rdfsDatatype) ? 'data' : statements.types.includes(V.owlClass) ? 'class' : sort;
        const object = objects.get(keys[0])!;

        if (!this._fits(statements, [V.owlClass, V.rdfsDatatype])) {
            return undefined;
        }

        switch (keys[0]) {
            case V.owlIntersectionOf:
            case V.owlUnionOf:
                return this._boolean(keys[0] === V.owlIntersectionOf ? 'and' : 'or', object, ownSort);
            case V.owlComplementOf:
                return ownSort === 'class' ? this._complement(object, 'class') : undefined;
            case V.owlDatatypeComplementOf:
                return statements.types.includes(V.owlClass) ? undefined : this._complement(object, 'data');
            case V.owlOneOf:
                return this._oneOf(object);
            default:
                return undefined;
        }
    }

    /**
     * Read an intersection or union of at least two operands.
     * @param type The kind of the expression.
     * @param list The head of the list of operands.
     * @param sort Whether its operands are class expressions or data ranges.
     * @returns The tree, or `undefined` where it is not well-formed.
     */
    private _boolean(type: 'and' | 'or', list: Quad_Object, sort: Sort): ExpressionNode | undefined {
        const operands = this._operands(list, sort);

        return operands && operands.length >= 2 ? { type, operands } : undefined;
    }

    /**
     * Read a complement.
     * @param operand The term of the operand.
     * @param sort Whether it is a class expression or a data range.
     * @returns The tree, or `undefined` where it is not well-formed.
     */
    private _complement(operand: Quad_Object, sort: Sort): ExpressionNode | undefined {
        const node = this.read(operand, sort);

        return node ? { type: 'not', operand: node } : undefined;
    }

    /**
     * Read an enumeration of individuals, or of literals.
     * @param list The head of the list of items.
     * @returns The tree, or `undefined` where it is not well-formed or mixes both.
     */
    private _oneOf(list: Quad_Object): OneOfNode | undefined {
        const items = this._items(list);

        if (!items || items.length === 0) {
            return undefined;
        }

        const literals = items.every(item => item.termType === 'Literal');
        const individuals = items.every(item => item.termType === 'NamedNode');

        if (!literals && !individuals) {
            return undefined;
        }

        return { type: 'oneOf', items: items.map(item => item.termType === 'Literal' ? this._literal(item) : this._name(item.value, 'individual')) };
    }

    /**
     * Read a datatype restricted by facets.
     * @param objects The objects of the statements about its node.
     * @returns The tree, or `undefined` where it is not well-formed.
     */
    private _facets(objects: Map<string, Quad_Object>): FacetsNode | undefined {
        const datatype = objects.get(V.owlOnDatatype)!;
        const restrictions = this._items(objects.get(V.owlWithRestrictions)!);

        if (datatype.termType !== 'NamedNode' || !restrictions || restrictions.length === 0) {
            return undefined;
        }

        const facets = restrictions.map(restriction => this._facet(restriction));

        if (facets.some(facet => facet === undefined)) {
            return undefined;
        }

        return { type: 'facets', datatype: this._name(datatype.value, 'datatype'), facets: facets as FacetsNode['facets'] };
    }

    /**
     * Read a facet restriction: a blank node with one statement of a facet and a literal.
     * @param term The node.
     * @returns The keyword and value, or `undefined` where it is no facet restriction.
     */
    private _facet(term: Term): FacetsNode['facets'][number] | undefined {
        const statements = term.termType === 'BlankNode' ? this._statementsAbout(term) : undefined;

        if (!statements || statements.types.length > 0 || statements.objects.size !== 1) {
            return undefined;
        }

        const [[predicate, value]] = [...statements.objects];
        const keyword = FACET_KEYWORDS.get(predicate);

        return keyword && value.termType === 'Literal' ? { keyword, value: this._literal(value) } : undefined;
    }

    /**
     * Read a restriction.
     * @param objects The objects of the statements about its node.
     * @returns The tree, or `undefined` where it is not well-formed.
     */
    private _restriction(objects: Map<string, Quad_Object>): RestrictionNode | undefined {
        const property = this._property(objects.get(V.owlOnProperty)!);
        const rest = [...objects.keys()].filter(predicate => predicate !== V.owlOnProperty);

        if (!property || rest.length === 0 || rest.length > 2) {
            return undefined;
        }

        const restriction = { type: 'restriction' as const, property: property.name, inverse: property.inverse };

        if (rest.length === 2) {
            return this._qualifiedCardinality(restriction, objects, rest);
        }

        const [predicate] = rest;
        const object = objects.get(predicate)!;

        if (predicate === V.owlHasSelf) {
            return this._isTrue(object) ? { ...restriction, quantifier: 'Self' } : undefined;
        }

        if (predicate === V.owlHasValue) {
            return this._hasValue(restriction, object);
        }

        const quantifier = VALUE_QUANTIFIERS.get(predicate) ?? CARDINALITY_QUANTIFIERS.get(predicate);

        if (!quantifier) {
            return undefined;
        }

        if (CARDINALITY_QUANTIFIERS.has(predicate)) {
            const cardinality = this._cardinality(object);

            return cardinality !== undefined ? { ...restriction, quantifier, cardinality } : undefined;
        }

        const filler = this.read(object, 'class');

        return filler ? { ...restriction, quantifier, filler } : undefined;
    }

    /**
     * Read a value restriction: of an individual, or of a literal.
     * @param restriction The parts of the restriction read so far.
     * @param value The value.
     * @returns The tree, or `undefined` where the value is a blank node.
     */
    private _hasValue(restriction: Pick<RestrictionNode, 'type' | 'property' | 'inverse'>, value: Quad_Object): RestrictionNode | undefined {
        if (value.termType === 'NamedNode') {
            return { ...restriction, quantifier: 'value', filler: this._name(value.value, 'individual') };
        }

        if (value.termType === 'Literal') {
            return { ...restriction, quantifier: 'value', filler: this._literal(value) };
        }

        return undefined;
    }

    /**
     * Read a qualified cardinality restriction: its number and its class or data range.
     * @param restriction The parts of the restriction read so far.
     * @param objects The objects of the statements about its node.
     * @param predicates The predicates besides `owl:onProperty`.
     * @returns The tree, or `undefined` where it is not well-formed.
     */
    private _qualifiedCardinality(restriction: Pick<RestrictionNode, 'type' | 'property' | 'inverse'>, objects: Map<string, Quad_Object>, predicates: string[]): RestrictionNode | undefined {
        const numberPredicate = predicates.find(predicate => QUALIFIED_CARDINALITY_QUANTIFIERS.has(predicate));
        const fillerPredicate = predicates.find(predicate => predicate === V.owlOnClass || predicate === V.owlOnDataRange);

        if (!numberPredicate || !fillerPredicate) {
            return undefined;
        }

        const cardinality = this._cardinality(objects.get(numberPredicate)!);
        const filler = this.read(objects.get(fillerPredicate)!, fillerPredicate === V.owlOnClass ? 'class' : 'data');
        const quantifier = QUALIFIED_CARDINALITY_QUANTIFIERS.get(numberPredicate)!;

        return cardinality !== undefined && filler ? { ...restriction, quantifier, cardinality, filler } : undefined;
    }

    /**
     * Read a property expression: a property, or a blank node that is the inverse of one.
     * @param term The term.
     * @returns The property and whether it is inverse, or `undefined` where it is neither.
     */
    private _property(term: Quad_Object): { name: NameNode; inverse: boolean } | undefined {
        if (term.termType === 'NamedNode') {
            return { name: this._name(term.value, 'property'), inverse: false };
        }

        const statements = term.termType === 'BlankNode' ? this._statementsAbout(term) : undefined;
        const inverseOf = statements?.objects.get(V.owlInverseOf);

        if (!statements || statements.types.length > 0 || statements.objects.size !== 1 || inverseOf?.termType !== 'NamedNode') {
            return undefined;
        }

        return { name: this._name(inverseOf.value, 'property'), inverse: true };
    }

    /**
     * Read the operands of an intersection or union.
     * @param list The head of their list.
     * @param sort Whether they are class expressions or data ranges.
     * @returns The trees, or `undefined` where one is not well-formed.
     */
    private _operands(list: Quad_Object, sort: Sort): ExpressionNode[] | undefined {
        const items = this._items(list);
        const operands = items?.map(item => this.read(item, sort));

        return operands && operands.every(operand => operand !== undefined) ? operands as ExpressionNode[] : undefined;
    }

    /**
     * Read the items of a list whose cells are blank nodes held nowhere else.
     * @param head The head of the list.
     * @returns The items, or `undefined` where it is no well-formed list.
     */
    private _items(head: Term): Quad_Object[] | undefined {
        const items: Quad_Object[] = [];
        let cell: Term = head;

        while (!(cell.termType === 'NamedNode' && cell.value === V.rdfNil)) {
            const statements = cell.termType === 'BlankNode' ? this._statementsAbout(cell) : undefined;
            const first = statements?.objects.get(V.rdfFirst);
            const rest = statements?.objects.get(V.rdfRest);

            if (!statements || statements.types.length > 0 || statements.objects.size !== 2 || !first || !rest) {
                return undefined;
            }

            items.push(first);
            cell = rest;
        }

        return items;
    }

    /**
     * The statements about a blank node, read once: a node read twice is held twice or in a cycle.
     * @param node The node.
     * @returns Its types and the one object of each other predicate, or `undefined` where it was
     * read before or states a predicate twice.
     */
    private _statementsAbout(node: BlankNode): NodeStatements | undefined {
        if (this._visited.has(node.value)) {
            return undefined;
        }

        this._visited.add(node.value);

        const types: string[] = [];
        const objects = new Map<string, Quad_Object>();

        for (const quad of this._statementsOf(node)) {
            const predicate = quad.predicate.value;

            if (predicate === V.rdfType && quad.object.termType === 'NamedNode') {
                types.push(quad.object.value);
            } else if (objects.has(predicate)) {
                return undefined;
            } else {
                objects.set(predicate, quad.object);
            }
        }

        return { types, objects };
    }

    /**
     * Whether a node is typed only with types that fit its expression.
     * @param statements The statements about the node.
     * @param allowed The IRIs of the types that fit.
     * @returns Whether it is; one type at most.
     */
    private _fits(statements: NodeStatements, allowed: string[]): boolean {
        return statements.types.length <= 1 && statements.types.every(type => allowed.includes(type));
    }

    /**
     * The number of a cardinality restriction.
     * @param term The literal.
     * @returns The number as written, or `undefined` where it is no non-negative integer.
     */
    private _cardinality(term: Quad_Object): string | undefined {
        if (term.termType !== 'Literal' || !CARDINALITY_DATATYPES.has(term.datatype.value) || !/^\d+$/.test(term.value)) {
            return undefined;
        }

        return term.value;
    }

    /**
     * Whether a term is the boolean literal true.
     * @param term The term.
     * @returns Whether it is.
     */
    private _isTrue(term: Quad_Object): boolean {
        return term.termType === 'Literal' && term.datatype.value === V.xsdBoolean && (term.value === 'true' || term.value === '1');
    }

    /**
     * Create the tree of a name.
     * @param iri The IRI.
     * @param position The place it takes.
     * @returns The tree.
     */
    private _name(iri: string, position: ManchesterNamePosition): NameNode {
        return { type: 'name', iri, position };
    }

    /**
     * Create the tree of a literal.
     * @param literal The literal.
     * @returns The tree.
     */
    private _literal(literal: Literal): LiteralNode {
        return { type: 'literal', literal };
    }
}
