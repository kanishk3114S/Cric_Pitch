// test/helpers/mockGoogle.js
// Minimal googleapis Docs v1 / Drive v3 doubles that record every call.

/**
 * Builds a Docs API document from [{ text, style? , bullet? }] paragraphs,
 * computing startIndex/endIndex exactly like Google Docs (body starts at 1).
 */
export function makeDoc(documentId, title, paragraphs) {
  let index = 1;
  const content = [{ startIndex: 0, endIndex: 1, sectionBreak: {} }];
  for (const p of paragraphs) {
    const text = p.text.endsWith('\n') ? p.text : `${p.text}\n`;
    content.push({
      startIndex: index,
      endIndex: index + text.length,
      paragraph: {
        elements: [{ startIndex: index, endIndex: index + text.length, textRun: { content: text } }],
        paragraphStyle: { namedStyleType: p.style || 'NORMAL_TEXT' },
        ...(p.bullet ? { bullet: { listId: 'l1' } } : {}),
      },
    });
    index += text.length;
  }
  return { documentId, title, body: { content } };
}

export function createMockGoogle({ documents = {}, listFiles = [], folderFiles = null, failWith = null } = {}) {
  const calls = { docsGet: [], docsCreate: [], batchUpdate: [], filesList: [], filesGet: [], filesUpdate: [], filesDelete: [] };
  const maybeFail = () => {
    if (failWith) throw failWith;
  };

  const docs = {
    documents: {
      async get({ documentId }) {
        calls.docsGet.push(documentId);
        maybeFail();
        const doc = documents[documentId];
        if (!doc) {
          const err = new Error('Requested entity was not found.');
          err.response = { status: 404, data: { error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND' } } };
          throw err;
        }
        return { data: doc };
      },
      async create({ requestBody }) {
        calls.docsCreate.push(requestBody);
        maybeFail();
        const documentId = 'newDoc_1234567890';
        documents[documentId] = makeDoc(documentId, requestBody.title, []);
        return { data: { documentId, title: requestBody.title } };
      },
      async batchUpdate({ documentId, requestBody }) {
        calls.batchUpdate.push({ documentId, requests: requestBody.requests });
        maybeFail();
        const replies = requestBody.requests.map((r) => (r.replaceAllText ? { replaceAllText: { occurrencesChanged: 2 } } : {}));
        return { data: { replies } };
      },
    },
  };

  const drive = {
    files: {
      async list(params) {
        calls.filesList.push(params);
        maybeFail();
        const inFolder = params.q.includes(' in parents');
        return { data: { files: inFolder && folderFiles !== null ? folderFiles : listFiles } };
      },
      async get(params) {
        calls.filesGet.push(params);
        return { data: { parents: ['rootFolder'] } };
      },
      async update(params) {
        calls.filesUpdate.push(params);
        maybeFail();
        const doc = documents[params.fileId];
        return { data: { id: params.fileId, name: doc?.title || 'Doc', trashed: Boolean(params.requestBody?.trashed) } };
      },
      async delete(params) {
        calls.filesDelete.push(params);
        return { data: {} };
      },
    },
  };

  return { docs, drive, calls, documents };
}
