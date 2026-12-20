// STOKLY — lettura a pezzi di un grande file JSON (i backup con le foto possono pesare decine di MB).
// Il file non viene mai caricato per intero in memoria: si legge un blocco alla volta e si consegna
// un elemento per volta (un articolo, una vendita, le foto di un articolo...).
//
// Forma accettata: un oggetto { "chiave": valore, ... } in cui i valori possono essere anche elenchi.
// Per ogni elenco di primo livello si ottengono i singoli elementi come testo JSON, da leggere con JSON.parse.
// Funziona su qualsiasi disposizione del file (anche tutto su una riga, come i backup della 1.0.0).

const WHITESPACE = new Set([32, 9, 10, 13]);
const BAD_JSON = 'Il file non è un JSON valido (forse è incompleto o danneggiato).';

class Reader {
  constructor(iterator) {
    this.iterator = iterator;
    this.text = '';
    this.at = 0; // posizione corrente dentro `text`
    this.ended = false;
  }

  // Scarta il testo già letto e aggiunge il blocco successivo. false = non c'è altro.
  async fill() {
    if (this.ended) return false;
    const { value, done } = await this.iterator.next();
    if (done) { this.ended = true; return false; }
    this.text = this.text.slice(this.at) + value;
    this.at = 0;
    return true;
  }

  async peek() {
    for (;;) {
      while (this.at < this.text.length && WHITESPACE.has(this.text.charCodeAt(this.at))) this.at += 1;
      if (this.at < this.text.length) return this.text[this.at];
      if (!(await this.fill())) return null;
    }
  }

  async expect(char) {
    if ((await this.peek()) !== char) throw new Error(BAD_JSON);
    this.at += 1;
  }

  // Testo del prossimo valore JSON completo (oggetto, elenco, stringa o valore semplice).
  async valueText() {
    if ((await this.peek()) === null) throw new Error(BAD_JSON);
    let pos = 0; // relativa a this.at
    let depth = 0;
    let inString = false;
    let primitive = false;
    for (;;) {
      const text = this.text;
      const base = this.at;
      while (base + pos < text.length) {
        if (inString) {
          let quote = text.indexOf('"', base + pos);
          while (quote !== -1) {
            let slashes = 0;
            while (quote - 1 - slashes >= base && text.charCodeAt(quote - 1 - slashes) === 92) slashes += 1;
            if (slashes % 2 === 0) break;
            quote = text.indexOf('"', quote + 1);
          }
          if (quote === -1) { pos = text.length - base; break; }
          inString = false;
          pos = quote - base + 1;
          if (depth === 0) return this.take(pos);
          continue;
        }
        const code = text.charCodeAt(base + pos);
        if (primitive) {
          if (code === 44 || code === 93 || code === 125 || WHITESPACE.has(code)) return this.take(pos);
          pos += 1;
        } else if (code === 34) { inString = true; pos += 1; }
        else if (code === 123 || code === 91) { depth += 1; pos += 1; }
        else if (code === 125 || code === 93) {
          depth -= 1;
          pos += 1;
          if (depth === 0) return this.take(pos);
          if (depth < 0) throw new Error(BAD_JSON);
        } else if (depth === 0) { primitive = true; pos += 1; }
        else pos += 1;
      }
      if (!(await this.fill())) {
        if (primitive && !inString && depth === 0) return this.take(pos);
        throw new Error(BAD_JSON);
      }
    }
  }

  take(length) {
    const value = this.text.slice(this.at, this.at + length);
    this.at += length;
    return value;
  }
}

/**
 * Generatore asincrono. Produce:
 *   { type: 'value', key, text }        un valore di primo livello che non è un elenco
 *   { type: 'array-start', key }        inizio di un elenco
 *   { type: 'item', key, text }         un elemento dell'elenco
 *   { type: 'array-end', key }          fine dell'elenco
 */
export async function* scanJson(chunks) {
  const reader = new Reader(chunks[Symbol.asyncIterator]());
  await reader.expect('{');
  if ((await reader.peek()) === '}') { reader.at += 1; } else {
    for (;;) {
      if ((await reader.peek()) !== '"') throw new Error(BAD_JSON);
      const key = JSON.parse(await reader.valueText());
      await reader.expect(':');
      if ((await reader.peek()) === '[') {
        reader.at += 1;
        yield { type: 'array-start', key };
        if ((await reader.peek()) === ']') reader.at += 1;
        else {
          for (;;) {
            yield { type: 'item', key, text: await reader.valueText() };
            const next = await reader.peek();
            reader.at += 1;
            if (next === ']') break;
            if (next !== ',') throw new Error(BAD_JSON);
          }
        }
        yield { type: 'array-end', key };
      } else {
        yield { type: 'value', key, text: await reader.valueText() };
      }
      const next = await reader.peek();
      reader.at += 1;
      if (next === '}') break;
      if (next !== ',') throw new Error(BAD_JSON);
    }
  }
  if ((await reader.peek()) !== null) throw new Error(BAD_JSON);
}

/** Blocchi di testo di un file (o Blob), da 4 MB. I caratteri accentati non vengono spezzati. */
export async function* blobChunks(blob, size = 4 * 1024 * 1024) {
  const decoder = new TextDecoder('utf-8');
  for (let offset = 0; offset < blob.size; offset += size) {
    const buffer = await blob.slice(offset, offset + size).arrayBuffer();
    const text = decoder.decode(buffer, { stream: true });
    if (text) yield text;
  }
  const tail = decoder.decode();
  if (tail) yield tail;
}
