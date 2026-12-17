import { describe, it, expect } from 'vitest';
import { RdfDataFactory } from '../data-factory.js';
import { TurtleLexer } from '@faubulous/mentor-rdf-parsers';
import { isTripleTerm, isReifier, termToString, parseLanguageTag, formatLanguageTag, getLanguageTagSpellings } from './terms.js';
import type { TripleTerm, Reifier } from './types.js';

describe('isTripleTerm', () => {
    it('should return true for a triple term', () => {
        const tripleTerm: TripleTerm = {
            termType: 'TripleTerm',
            subject: RdfDataFactory.namedNode('http://example.org/s'),
            predicate: RdfDataFactory.namedNode('http://example.org/p'),
            object: RdfDataFactory.namedNode('http://example.org/o'),
            equals: () => false
        };
        expect(isTripleTerm(tripleTerm)).toBe(true);
    });

    it('should return false for a named node', () => {
        expect(isTripleTerm(RdfDataFactory.namedNode('http://example.org/s'))).toBe(false);
    });

    it('should return false for a blank node', () => {
        expect(isTripleTerm(RdfDataFactory.blankNode('b0'))).toBe(false);
    });

    it('should return false for a literal', () => {
        expect(isTripleTerm(RdfDataFactory.literal('hello'))).toBe(false);
    });

    it('should return false for null', () => {
        expect(isTripleTerm(null as any)).toBe(false);
    });
});

describe('isReifier', () => {
    it('should return true for a reifier', () => {
        const reifier: Reifier = {
            termType: 'Reifier',
            id: RdfDataFactory.namedNode('http://example.org/r'),
            triple: {
                subject: RdfDataFactory.namedNode('http://example.org/s'),
                predicate: RdfDataFactory.namedNode('http://example.org/p'),
                object: RdfDataFactory.namedNode('http://example.org/o')
            },
            equals: () => false
        };
        expect(isReifier(reifier)).toBe(true);
    });

    it('should return false for a named node', () => {
        expect(isReifier(RdfDataFactory.namedNode('http://example.org/s'))).toBe(false);
    });

    it('should return false for a blank node', () => {
        expect(isReifier(RdfDataFactory.blankNode('b0'))).toBe(false);
    });

    it('should return false for null', () => {
        expect(isReifier(null as any)).toBe(false);
    });
});

describe('termToString', () => {
    it('should return empty string for null', () => {
        expect(termToString(null as any)).toBe('');
    });

    it('should format a named node', () => {
        expect(termToString(RdfDataFactory.namedNode('http://example.org/foo'))).toBe('<http://example.org/foo>');
    });

    it('should format a blank node', () => {
        expect(termToString(RdfDataFactory.blankNode('b0'))).toBe('_:b0');
    });

    it('should format a plain literal', () => {
        const result = termToString(RdfDataFactory.literal('hello'));
        expect(result).toContain('"hello"');
    });

    it('should format a language-tagged literal', () => {
        const result = termToString(RdfDataFactory.literal('hello', 'en'));
        expect(result).toContain('"hello"');
        expect(result).toContain('@en');
    });

    it('should format a datatyped literal', () => {
        const result = termToString(RdfDataFactory.literal('42', RdfDataFactory.namedNode('http://www.w3.org/2001/XMLSchema#integer')));
        expect(result).toContain('"42"');
        expect(result).toContain('http://www.w3.org/2001/XMLSchema#integer');
    });

    it('should format a variable', () => {
        expect(termToString(RdfDataFactory.variable('x'))).toBe('?x');
    });

    it('should format the default graph', () => {
        expect(termToString(RdfDataFactory.defaultGraph())).toBe('');
    });

    it('should format a triple term', () => {
        const tripleTerm: TripleTerm = {
            termType: 'TripleTerm',
            subject: RdfDataFactory.namedNode('http://example.org/s'),
            predicate: RdfDataFactory.namedNode('http://example.org/p'),
            object: RdfDataFactory.namedNode('http://example.org/o'),
            equals: () => false
        };
        expect(termToString(tripleTerm)).toBe('<<(<http://example.org/s> <http://example.org/p> <http://example.org/o>)>>');
    });

    it('should format a nested triple term', () => {
        const inner: TripleTerm = {
            termType: 'TripleTerm',
            subject: RdfDataFactory.namedNode('http://example.org/s'),
            predicate: RdfDataFactory.namedNode('http://example.org/p'),
            object: RdfDataFactory.namedNode('http://example.org/o'),
            equals: () => false
        };
        const outer: TripleTerm = {
            termType: 'TripleTerm',
            subject: inner,
            predicate: RdfDataFactory.namedNode('http://example.org/p2'),
            object: RdfDataFactory.namedNode('http://example.org/o2'),
            equals: () => false
        };
        const result = termToString(outer);
        expect(result).toContain('<<(');
        expect(result).toContain('<<(<http://example.org/s>');
    });
});

describe('parseLanguageTag', () => {
    it('should parse a simple language tag', () => {
        expect(parseLanguageTag('en')).toEqual({ language: 'en' });
    });

    it('should parse a language tag with region', () => {
        expect(parseLanguageTag('en-US')).toEqual({ language: 'en-US' });
    });

    it('should parse an RDF 1.2 language tag with ltr direction', () => {
        expect(parseLanguageTag('en--ltr')).toEqual({ language: 'en', direction: 'ltr' });
    });

    it('should parse an RDF 1.2 language tag with rtl direction', () => {
        expect(parseLanguageTag('ar--rtl')).toEqual({ language: 'ar', direction: 'rtl' });
    });

    it('should parse a language tag with region and direction', () => {
        expect(parseLanguageTag('en-US--ltr')).toEqual({ language: 'en-US', direction: 'ltr' });
    });
});

describe('formatLanguageTag', () => {
    it('should format a simple language tag', () => {
        expect(formatLanguageTag('en')).toBe('en');
    });

    it('should format a language tag with ltr direction', () => {
        expect(formatLanguageTag('en', 'ltr')).toBe('en--ltr');
    });

    it('should format a language tag with rtl direction', () => {
        expect(formatLanguageTag('ar', 'rtl')).toBe('ar--rtl');
    });

    it('should omit direction when undefined', () => {
        expect(formatLanguageTag('en', undefined)).toBe('en');
    });
});

describe('getLanguageTagSpellings', () => {
    it('gets the first spelling of each language tag by its lower case form, without the direction', () => {
        const tokens = new TurtleLexer().tokenize('<s> <p> "a"@en-US, "b"@en-us, "c"@AR--rtl .').tokens;

        expect(getLanguageTagSpellings(tokens)).toEqual({ 'en-us': 'en-US', ar: 'AR' });
    });
});
