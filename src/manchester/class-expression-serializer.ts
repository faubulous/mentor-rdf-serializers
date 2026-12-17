import { ManchesterLexer, ManchesterToken, ManchesterVocabulary as V } from '@faubulous/mentor-rdf-parsers';
import type { Quad_Object } from '@rdfjs/types';
import { escapeIri, escapeLocalName, escapeString } from '../utilities/escaping.js';
import { isDecimal, isInteger } from '../utilities/literals.js';
import { findPrefix } from '../utilities/prefixes.js';
import { formatLanguageTag } from '../utilities/terms.js';
import type { ClassExpressionSerialization } from './class-expression-serialization.js';
import type { ClassExpressionSerializerOptions } from './class-expression-serializer-options.js';
import { ClassExpressionTreeReader, type StatementLookup } from './class-expression-tree-reader.js';
import type { ExpressionNode, FacetsNode, LiteralNode, NameNode, OneOfNode, RestrictionNode } from './class-expression-tree.js';
import type { ManchesterNamePosition } from './manchester-name-position.js';
import { ManchesterTextWriter } from './manchester-text-writer.js';

/**
 * How tightly each kind of expression binds: a union least, then an intersection, then a
 * complement; restrictions and atomic expressions most.
 */
const BINDING: Record<ExpressionNode['type'], number> = {
    or: 1,
    and: 2,
    not: 3,
    restriction: 4,
    name: 4,
    literal: 4,
    oneOf: 4,
    facets: 4
};

/**
 * The binding an operand needs to be written without parentheses, by the expression it is in.
 */
const OPERAND_BINDING = { or: 2, and: 3, not: 3, filler: 3 };

/**
 * The lexical forms of numbers that can be written as a float literal, such as `1.5f`.
 */
const FLOAT_LEXICAL = /^[+-]?(?:\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)$/;

/**
 * Writes class expressions and data ranges in the OWL 2 Manchester syntax, such as
 * `Pizza and (hasTopping some (Cheese or Tomato))`, from the RDF statements the OWL 2 mapping to
 * RDF graphs writes them as. Parentheses are written where the binding of the keywords needs them,
 * and around restrictions within other expressions. A term that is no well-formed expression, such as a blank node with other statements, is
 * not written.
 * https://www.w3.org/TR/owl2-manchester-syntax/
 */
export class ManchesterClassExpressionSerializer {
    private readonly _lexer = new ManchesterLexer();

    /**
     * @param _options The prefixes, or how entities are named.
     */
    constructor(private readonly _options: ClassExpressionSerializerOptions = {}) {
    }

    /**
     * Write a name in the Manchester syntax: as it is where it reads as one simple name, such as
     * `Pizza`, else in single quotes, such as `'has topping'` or `'some'`.
     * @param name The name, such as a label.
     * @returns The name as it is written.
     */
    quoteName(name: string): string {
        const lexed = this._lexer.tokenize(name);
        const [token] = lexed.tokens;
        const simple = lexed.errors.length === 0 && lexed.tokens.length === 1 && token.tokenType === ManchesterToken.SIMPLE_NAME && token.image === name;

        return simple ? name : `'${name.replace(/[\\']/g, '\\$&')}'`;
    }

    /**
     * Write a class expression or data range.
     * @param term The term of the expression: a named class or datatype, or a blank node.
     * @param statementsOf Looks up the statements about a blank node.
     * @param expect Whether a class expression or a data range is written. Defaults to a class
     * expression.
     * @returns The text with its tokens, or `undefined` where the term is no well-formed expression.
     */
    serialize(term: Quad_Object, statementsOf: StatementLookup, expect: 'class' | 'dataRange' = 'class'): ClassExpressionSerialization | undefined {
        const tree = new ClassExpressionTreeReader(statementsOf).read(term, expect === 'class' ? 'class' : 'data');

        if (!tree) {
            return undefined;
        }

        const writer = new ManchesterTextWriter();

        this._expression(tree, writer);

        return writer.toSerialization();
    }

    /**
     * Write an expression.
     * @param node The tree of the expression.
     * @param writer The writer.
     */
    private _expression(node: ExpressionNode, writer: ManchesterTextWriter): void {
        switch (node.type) {
            case 'name':
                this._name(node, writer);
                break;
            case 'literal':
                this._literal(node, writer);
                break;
            case 'and':
            case 'or':
                node.operands.forEach((operand, index) => {
                    if (index > 0) {
                        writer.write(node.type, 'keyword');
                    }

                    this._operand(operand, OPERAND_BINDING[node.type], writer);
                });
                break;
            case 'not':
                writer.write('not', 'keyword');
                this._operand(node.operand, OPERAND_BINDING.not, writer);
                break;
            case 'oneOf':
                this._oneOf(node, writer);
                break;
            case 'facets':
                this._facets(node, writer);
                break;
            default:
                this._restriction(node, writer);
        }
    }

    /**
     * Write an operand, in parentheses where it binds less tightly than its place needs, and a
     * restriction always, as Protégé writes them: `Pizza and (hasTopping some Cheese)`.
     * @param node The tree of the operand.
     * @param binding The binding its place needs.
     * @param writer The writer.
     */
    private _operand(node: ExpressionNode, binding: number, writer: ManchesterTextWriter): void {
        if (BINDING[node.type] >= binding && node.type !== 'restriction') {
            this._expression(node, writer);

            return;
        }

        writer.write('(', 'punctuation');
        this._expression(node, writer);
        writer.close(')');
    }

    /**
     * Write a restriction.
     * @param node The tree of the restriction.
     * @param writer The writer.
     */
    private _restriction(node: RestrictionNode, writer: ManchesterTextWriter): void {
        if (node.inverse) {
            writer.write('inverse', 'keyword');
        }

        this._name(node.property, writer);
        writer.write(node.quantifier, 'keyword');

        if (node.cardinality !== undefined) {
            writer.write(node.cardinality, 'literal');
        }

        if (node.filler) {
            this._operand(node.filler, OPERAND_BINDING.filler, writer);
        }
    }

    /**
     * Write an enumeration, `{a, b}`.
     * @param node The tree of the enumeration.
     * @param writer The writer.
     */
    private _oneOf(node: OneOfNode, writer: ManchesterTextWriter): void {
        writer.write('{', 'punctuation');

        node.items.forEach((item, index) => {
            if (index > 0) {
                writer.close(',');
            }

            this._expression(item, writer);
        });

        writer.close('}');
    }

    /**
     * Write a datatype restricted by facets, `xsd:integer[>= 0, < 10]`.
     * @param node The tree of the data range.
     * @param writer The writer.
     */
    private _facets(node: FacetsNode, writer: ManchesterTextWriter): void {
        this._name(node.datatype, writer);
        writer.close('[');

        node.facets.forEach(({ keyword, value }, index) => {
            if (index > 0) {
                writer.close(',');
            }

            writer.write(keyword, 'keyword');
            this._literal(value, writer);
        });

        writer.close(']');
    }

    /**
     * Write a name.
     * @param node The tree of the name.
     * @param writer The writer.
     * @param separate Whether a space separates it from the token before.
     */
    private _name(node: NameNode, writer: ManchesterTextWriter, separate = true): void {
        writer.write(this._nameOf(node.iri, node.position), 'entity', node.iri, separate);
    }

    /**
     * Name an entity, by the option, else by its prefixed name or IRI.
     * @param iri The IRI of the entity.
     * @param position The place the name takes.
     * @returns The name as it is written.
     */
    private _nameOf(iri: string, position: ManchesterNamePosition): string {
        if (this._options.nameOf) {
            return this._options.nameOf(iri, position);
        }

        const prefixed = findPrefix(iri, this._options.prefixes ?? {});

        return prefixed ? `${prefixed.prefix}:${escapeLocalName(prefixed.localName)}` : `<${escapeIri(iri)}>`;
    }

    /**
     * Write a literal: a number or boolean bare where its form allows, else a string with its
     * language or datatype.
     * @param node The tree of the literal.
     * @param writer The writer.
     */
    private _literal(node: LiteralNode, writer: ManchesterTextWriter): void {
        const { literal } = node;
        const bare = this._bareLiteral(literal.value, literal.datatype.value);

        if (bare !== undefined) {
            writer.write(bare, 'literal');

            return;
        }

        const string = `"${escapeString(literal.value)}"`;

        if (literal.language) {
            writer.write(`${string}@${formatLanguageTag(literal.language, literal.direction || undefined)}`, 'literal');

            return;
        }

        writer.write(string, 'literal');

        if (literal.datatype.value !== V.xsdString) {
            writer.write('^^', 'punctuation', undefined, false);
            this._name({ type: 'name', iri: literal.datatype.value, position: 'datatype' }, writer, false);
        }
    }

    /**
     * The bare form of a literal: an integer, decimal, float or boolean whose lexical form allows it.
     * @param value The lexical form.
     * @param datatype The IRI of the datatype.
     * @returns The bare form, or `undefined` where there is none.
     */
    private _bareLiteral(value: string, datatype: string): string | undefined {
        switch (datatype) {
            case V.xsdInteger:
                return isInteger(value) ? value : undefined;
            case V.xsdDecimal:
                return isDecimal(value) ? value : undefined;
            case V.xsdFloat:
                return FLOAT_LEXICAL.test(value) ? `${value}f` : undefined;
            case V.xsdBoolean:
                return value === 'true' || value === 'false' ? value : undefined;
            default:
                return undefined;
        }
    }
}
