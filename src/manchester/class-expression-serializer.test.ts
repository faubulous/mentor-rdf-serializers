import { describe, expect, it } from 'vitest';
import {
    ManchesterClassExpressionReader,
    TurtleObjectListReader,
    type ManchesterEntityKind,
    type ManchesterEntityResolver,
    type ManchesterName
} from '@faubulous/mentor-rdf-parsers';
import type { BlankNode, Quad } from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import { ManchesterClassExpressionSerializer } from './class-expression-serializer.js';
import type { StatementLookup } from './class-expression-tree-reader.js';

const factory = new DataFactory();

const EX = 'http://example.org/';
const XSD = 'http://www.w3.org/2001/XMLSchema#';

const PREFIXES: Record<string, string> = {
    ex: EX,
    owl: 'http://www.w3.org/2002/07/owl#',
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
    xsd: XSD
};

/**
 * The kinds of the entities of the tests that are not classes.
 */
const KINDS: Record<string, ManchesterEntityKind> = {
    [`${EX}hasTopping`]: 'objectProperty',
    [`${EX}hasCalories`]: 'dataProperty',
    [`${EX}margherita`]: 'individual',
    [`${XSD}integer`]: 'datatype',
    [`${XSD}string`]: 'datatype'
};

/**
 * Resolves the prefixed names of the tests; entities of no other kind are classes.
 */
const RESOLVER: ManchesterEntityResolver = {
    resolve(name: ManchesterName) {
        const [prefix, local] = name.text.split(/:(.*)/);

        return name.form === 'prefixed' && PREFIXES[prefix] ? { iri: PREFIXES[prefix] + local } : undefined;
    },
    kindOf(iri: string) {
        return KINDS[iri] ?? (iri.startsWith(EX) ? 'class' : undefined);
    }
};

/**
 * Look up statements in a list of quads.
 * @param quads The quads.
 * @returns The lookup.
 */
function lookupOf(quads: readonly Quad[]): StatementLookup {
    return (node: BlankNode) => quads.filter(quad => quad.subject.equals(node));
}

/**
 * Write the expression of a Turtle object.
 * @param turtle The object in Turtle, such as `[ owl:onProperty ex:p ; owl:someValuesFrom ex:C ]`.
 * @param expected Whether a class expression or data range is written.
 * @returns The text, or `undefined` where it is no expression.
 */
function serializeTurtle(turtle: string, expected: 'class' | 'dataRange' = 'class'): string | undefined {
    const read = new TurtleObjectListReader().read(turtle, PREFIXES)!;

    return new ManchesterClassExpressionSerializer({ prefixes: PREFIXES }).serialize(read.objects[0], lookupOf(read.quads), expected)?.text;
}

/**
 * Read a Manchester text and write its expressions back.
 * @param text The text.
 * @param expected Whether it holds class expressions or data ranges.
 * @returns The expressions as written.
 */
function roundTrip(text: string, expected: 'class' | 'dataRange' = 'class'): (string | undefined)[] {
    const read = new ManchesterClassExpressionReader().read(text, RESOLVER, { expect: expected });

    expect(read.problems).toEqual([]);

    const serializer = new ManchesterClassExpressionSerializer({ prefixes: PREFIXES });

    return read.expressions.map(expression => serializer.serialize(expression.term, lookupOf(read.quads), expected)?.text);
}

describe('ManchesterClassExpressionSerializer', () => {
    describe('round trip', () => {
        it.each([
            'ex:Pizza',
            'ex:hasTopping some ex:Cheese',
            'ex:hasTopping only (ex:Cheese or ex:Tomato)',
            'ex:hasTopping value ex:margherita',
            'ex:hasTopping Self',
            'ex:hasTopping min 2',
            'ex:hasTopping max 3 ex:Cheese',
            'ex:hasTopping exactly 1 (ex:Cheese and ex:Tomato)',
            'ex:hasCalories some xsd:integer[>= 0, < 1000]',
            'ex:hasCalories exactly 1 xsd:integer',
            'ex:hasCalories value 250',
            'ex:hasCalories value "about \\"250\\""@en',
            'ex:hasCalories value 2.5f',
            'ex:hasCalories value 1.5',
            'ex:hasCalories value "x"^^xsd:integer',
            'inverse ex:hasTopping some ex:Pizza',
            'not ex:Pizza',
            'not (ex:Pizza or ex:Cheese)',
            'ex:Pizza or ex:Cheese and not ex:Tomato',
            '(ex:Pizza or ex:Cheese) and ex:Tomato',
            'ex:Pizza and (ex:hasTopping some ex:Cheese)',
            'ex:hasTopping some (ex:hasTopping some ex:Cheese)',
            'not (ex:hasTopping some ex:Cheese)',
            'ex:hasTopping some not ex:Cheese',
            '{ex:margherita, ex:other}'
        ])('writes %s back as it is read', text => {
            expect(roundTrip(text)).toEqual([text]);
        });

        it.each([
            'xsd:integer[>= 0]',
            '{1, "two"}',
            'not xsd:integer',
            'xsd:string or xsd:integer',
            'xsd:string[length 5, pattern "[a-z]*"]'
        ])('writes the data range %s back as it is read', text => {
            expect(roundTrip(text, 'dataRange')).toEqual([text]);
        });
    });

    describe('well-formed expressions only', () => {
        it('writes expressions without the types of their nodes', () => {
            expect(serializeTurtle('[ owl:onProperty ex:hasTopping ; owl:someValuesFrom [ owl:unionOf ( ex:A ex:B ) ] ]')).toBe('ex:hasTopping some (ex:A or ex:B)');
        });

        it.each([
            ['a node with another statement', '[ owl:onProperty ex:p ; owl:someValuesFrom ex:C ; rdfs:label "x" ]'],
            ['a node with a type that does not fit', '[ a owl:Class ; owl:onProperty ex:p ; owl:someValuesFrom ex:C ]'],
            ['a predicate stated twice', '[ owl:onProperty ex:p ; owl:someValuesFrom ex:C, ex:D ]'],
            ['a qualified cardinality without its class', '[ owl:onProperty ex:p ; owl:qualifiedCardinality "1"^^xsd:nonNegativeInteger ]'],
            ['a cardinality that is no number', '[ owl:onProperty ex:p ; owl:minCardinality "many" ]'],
            ['a union of one class', '[ owl:unionOf ( ex:A ) ]'],
            ['an enumeration of individuals and literals', '[ owl:oneOf ( ex:a 1 ) ]'],
            ['a list cell with another statement', '[ owl:unionOf [ rdf:first ex:A ; rdf:rest ( ex:B ) ; rdfs:label "x" ] ]'],
            ['a node without statements', '[]'],
            ['a literal', '"text"']
        ])('does not write %s', (_, turtle) => {
            expect(serializeTurtle(turtle)).toBeUndefined();
        });

        it('does not write a node held twice', () => {
            const read = new ManchesterClassExpressionReader().read('ex:hasTopping some ex:Cheese', RESOLVER);
            const restriction = read.expressions[0].term as BlankNode;
            const union = factory.blankNode();
            const cells = [factory.blankNode(), factory.blankNode()];
            const quads = [
                ...read.quads,
                factory.quad(union, factory.namedNode(`${PREFIXES.owl}unionOf`), cells[0]),
                factory.quad(cells[0], factory.namedNode(`${PREFIXES.rdf}first`), restriction),
                factory.quad(cells[0], factory.namedNode(`${PREFIXES.rdf}rest`), cells[1]),
                factory.quad(cells[1], factory.namedNode(`${PREFIXES.rdf}first`), restriction),
                factory.quad(cells[1], factory.namedNode(`${PREFIXES.rdf}rest`), factory.namedNode(`${PREFIXES.rdf}nil`))
            ];

            expect(new ManchesterClassExpressionSerializer().serialize(union, lookupOf(quads))).toBeUndefined();
        });
    });

    describe('names', () => {
        it('writes IRIs without a prefix in angle brackets', () => {
            const serializer = new ManchesterClassExpressionSerializer({ prefixes: PREFIXES });

            expect(serializer.serialize(factory.namedNode('http://other.org/C'), () => [])?.text).toBe('<http://other.org/C>');
        });

        it('names entities by the option, with the place they take', () => {
            const read = new TurtleObjectListReader().read('[ owl:onProperty ex:hasTopping ; owl:hasValue ex:margherita ]', PREFIXES)!;
            const positions: string[] = [];
            const serializer = new ManchesterClassExpressionSerializer({
                nameOf: (iri, position) => {
                    positions.push(position);

                    return serializer.quoteName(iri === `${EX}hasTopping` ? 'has topping' : 'Margherita');
                }
            });

            expect(serializer.serialize(read.objects[0], lookupOf(read.quads))?.text).toBe('\'has topping\' value Margherita');
            expect(positions).toEqual(['property', 'individual']);
        });

        it('quotes names that are not one simple name', () => {
            const serializer = new ManchesterClassExpressionSerializer();

            expect(['Pizza', 'has-topping', 'has topping', 'some', 'ex:Pizza', '42', 'it\'s', '']
                .map(name => serializer.quoteName(name))).toEqual(['Pizza', 'has-topping', '\'has topping\'', '\'some\'', '\'ex:Pizza\'', '\'42\'', '\'it\\\'s\'', '\'\'']);
        });
    });

    describe('tokens', () => {
        it('tells keywords, entities with their IRIs, literals and punctuation', () => {
            const read = new TurtleObjectListReader().read('[ owl:onProperty ex:hasCalories ; owl:someValuesFrom [ owl:onDatatype xsd:integer ; owl:withRestrictions ( [ xsd:minInclusive 0 ] ) ] ]', PREFIXES)!;
            const result = new ManchesterClassExpressionSerializer({ prefixes: PREFIXES }).serialize(read.objects[0], lookupOf(read.quads))!;

            expect(result.text).toBe('ex:hasCalories some xsd:integer[>= 0]');
            expect(result.tokens.map(token => [result.text.slice(token.range.start, token.range.end), token.kind, token.iri])).toEqual([
                ['ex:hasCalories', 'entity', `${EX}hasCalories`],
                ['some', 'keyword', undefined],
                ['xsd:integer', 'entity', `${XSD}integer`],
                ['[', 'punctuation', undefined],
                ['>=', 'keyword', undefined],
                ['0', 'literal', undefined],
                [']', 'punctuation', undefined]
            ]);
        });
    });
});
