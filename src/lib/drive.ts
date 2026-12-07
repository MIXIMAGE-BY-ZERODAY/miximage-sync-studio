/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime?: string;
}

/**
 * Lists audio files from Google Drive
 */
export async function listDriveAudioFiles(accessToken: string): Promise<GoogleDriveFile[]> {
  const query = "mimeType contains 'audio/' and trashed = false";
  const fields = "files(id, name, mimeType, size, createdTime)";
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=${encodeURIComponent(fields)}&orderBy=name`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to list Drive files:', errorText);
    throw new Error(`Failed to load files from Google Drive: ${response.statusText}`);
  }

  const data = await response.json();
  return data.files || [];
}

/**
 * Downloads a file from Google Drive and returns it as a standard JavaScript File object
 */
export async function downloadDriveFile(
  accessToken: string,
  fileId: string,
  filename: string,
  onProgress?: (progress: number) => void
): Promise<File> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to download file:', errorText);
    throw new Error(`Failed to download file from Google Drive: ${response.statusText}`);
  }

  // Handle progress tracking if there's a Content-Length header
  const contentLength = response.headers.get('content-length');
  const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;

  if (totalBytes > 0 && onProgress && response.body) {
    const reader = response.body.getReader();
    let receivedBytes = 0;
    const chunks: Uint8Array[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      receivedBytes += value.length;
      onProgress(Math.min(100, Math.round((receivedBytes / totalBytes) * 100)));
    }

    const blob = new Blob(chunks, { type: response.headers.get('content-type') || 'audio/wav' });
    return new File([blob], filename, { type: blob.type });
  } else {
    // Fallback if progress tracking isn't possible
    const blob = await response.blob();
    if (onProgress) onProgress(100);
    return new File([blob], filename, { type: blob.type });
  }
}

/**
 * Uploads/saves a mastered file to Google Drive.
 * Uses a robust 2-step process (create metadata then upload binary).
 */
export async function uploadFileToDrive(
  accessToken: string,
  filename: string,
  fileBlob: Blob,
  onProgress?: (progress: number) => void
): Promise<string> {
  // Step 1: Create the metadata
  const metadataUrl = 'https://www.googleapis.com/drive/v3/files';
  const metadataResponse = await fetch(metadataUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: filename,
      mimeType: fileBlob.type || 'audio/wav',
    }),
  });

  if (!metadataResponse.ok) {
    const errorText = await metadataResponse.text();
    console.error('Failed to create Drive file metadata:', errorText);
    throw new Error(`Failed to create Google Drive file metadata: ${metadataResponse.statusText}`);
  }

  const metadata = await metadataResponse.json();
  const fileId = metadata.id;

  // Step 2: Upload the binary content
  const uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;
  
  if (onProgress) {
    // Since fetch doesn't support upload progress out of the box in all browsers easily without complex setups,
    // we can use a standard XMLHttpRequest to get real-time upload progress! This is extremely robust.
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PATCH', uploadUrl);
      xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
      xhr.setRequestHeader('Content-Type', fileBlob.type || 'audio/wav');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const progress = Math.round((event.loaded / event.total) * 100);
          onProgress(progress);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(fileId);
        } else {
          console.error('Failed to upload binary content:', xhr.responseText);
          reject(new Error(`Failed to upload file content to Google Drive: ${xhr.statusText}`));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error uploading file to Google Drive'));
      };

      xhr.send(fileBlob);
    });
  } else {
    // Fallback simple fetch upload
    const uploadResponse = await fetch(uploadUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': fileBlob.type || 'audio/wav',
      },
      body: fileBlob,
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('Failed to upload binary content:', errorText);
      throw new Error(`Failed to upload file content to Google Drive: ${uploadResponse.statusText}`);
    }

    return fileId;
  }
}

export interface GoogleDoc {
  title: string;
  documentId: string;
  content: string;
}

/**
 * Fetches a Google Doc's content and parses it into plain text
 */
export async function getGoogleDoc(accessToken: string, documentId: string): Promise<GoogleDoc> {
  const url = `https://docs.googleapis.com/v1/documents/${documentId}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to fetch Google Doc:', errorText);
    throw new Error(`Failed to load Google Doc: ${response.statusText}`);
  }

  const data = await response.json();
  const title = data.title || 'Untitled Document';
  const content = parseGoogleDocContent(data);

  return {
    title,
    documentId,
    content,
  };
}

/**
 * Creates a new Google Doc and returns its documentId
 */
export async function createGoogleDoc(accessToken: string, title: string): Promise<string> {
  const url = 'https://docs.googleapis.com/v1/documents';
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to create Google Doc:', errorText);
    throw new Error(`Failed to create Google Doc: ${response.statusText}`);
  }

  const data = await response.json();
  return data.documentId;
}

/**
 * Appends/updates content in a Google Doc using batchUpdate
 */
export async function updateGoogleDocContent(
  accessToken: string,
  documentId: string,
  text: string
): Promise<void> {
  const url = `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            text,
            location: {
              index: 1, // Insert at the very beginning of the document
            },
          },
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to update Google Doc content:', errorText);
    throw new Error(`Failed to update Google Doc: ${response.statusText}`);
  }
}

/**
 * Parses Google Docs JSON structure into readable text
 */
function parseGoogleDocContent(doc: any): string {
  if (!doc || !doc.body || !doc.body.content) return '';

  let text = '';
  for (const element of doc.body.content) {
    if (element.paragraph) {
      for (const run of element.paragraph.elements) {
        if (run.textRun && run.textRun.content) {
          text += run.textRun.content;
        }
      }
    } else if (element.table) {
      for (const row of element.table.tableRows) {
        for (const cell of row.tableCells) {
          for (const cellElement of cell.content) {
            if (cellElement.paragraph) {
              for (const run of cellElement.paragraph.elements) {
                if (run.textRun && run.textRun.content) {
                  text += run.textRun.content;
                }
              }
            }
          }
          text += '\t';
        }
        text += '\n';
      }
    }
  }
  return text;
}
