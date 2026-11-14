import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { streamDossierAsPDF } from '../services/pdf.service.js';

class MemoryWritable extends Writable {
  constructor() {
    super();
    this.chunks = [];
  }
  _write(chunk, encoding, callback) {
    this.chunks.push(chunk);
    callback();
  }
  toBuffer() {
    return Buffer.concat(this.chunks);
  }
}

describe('PDF Service & Streaming Suite', () => {
  it('streams a complete, valid PDF binary with headers and page content', async () => {
    const memoryStream = new MemoryWritable();

    const sampleDossier = {
      topic: '2019 World Cup Final - Lord\'s Cricket Ground',
      generatedAt: new Date().toISOString(),
      estimatedWordCount: 500,
      includeMedia: true,
      synthesizedReport: {
        executiveSummary: 'England defeated New Zealand on boundary countback after tied Super Over.',
        historicalContext: 'Lord\'s under overcast skies. Green pitch offering early seam movement.',
        tacticalBreakdown: 'Ferguson hostile short-pitch bowling vs Stokes reverse sweeps.',
        crucialMoments: [
          'Guptill direct-hit run out of MS Dhoni in semi-final context',
          'Overthrow ricochet off Stokes bat for 6 runs in final over',
        ],
        statisticalHighlights: [
          'Stokes 84 not out in regulation play',
          'Archer 15 runs defended in super over',
        ],
        directQuotes: [
          '"I said to Kane, I apologize for what happened" — Ben Stokes',
        ],
        visualArchiveLog: [
          {
            description: 'Stokes raising bat after tying the game',
            sourceUrl: 'https://espncricinfo.com/photo/12345',
          },
        ],
      },
      collectedImages: [
        {
          url: 'https://images.unsplash.com/photo-cricket',
          title: 'Lord\'s Pavilion',
        },
      ],
    };

    const completionPromise = new Promise((resolve, reject) => {
      memoryStream.on('finish', resolve);
      memoryStream.on('error', reject);
    });

    streamDossierAsPDF(sampleDossier, memoryStream);
    await completionPromise;

    const pdfBuffer = memoryStream.toBuffer();
    assert.ok(pdfBuffer.length > 1000, `PDF should be non-trivial size, got ${pdfBuffer.length} bytes`);

    // Verify PDF Magic Bytes (%PDF-)
    const header = pdfBuffer.slice(0, 5).toString('ascii');
    assert.strictEqual(header, '%PDF-', 'Buffer must begin with valid PDF signature %PDF-');
  });

  it('handles sparse or minimal dossier structures without crashing', async () => {
    const memoryStream = new MemoryWritable();
    const minimalDossier = {
      topic: 'Minimal Cricket Brief',
      synthesizedReport: {},
    };

    const completionPromise = new Promise((resolve, reject) => {
      memoryStream.on('finish', resolve);
      memoryStream.on('error', reject);
    });

    streamDossierAsPDF(minimalDossier, memoryStream);
    await completionPromise;

    const pdfBuffer = memoryStream.toBuffer();
    assert.ok(pdfBuffer.length > 500);
    assert.strictEqual(pdfBuffer.slice(0, 5).toString('ascii'), '%PDF-');
  });
});
