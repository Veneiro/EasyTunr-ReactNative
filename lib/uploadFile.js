/**
 * Añade un archivo a un FormData para subirlo (versión web).
 *
 * En web el archivo elegido llega como `File` (input type="file"); una grabación
 * llega como URI blob:, que se descarga para obtener el Blob.
 *
 * @param {FormData} formData
 * @param {string} field Nombre del campo del formulario.
 * @param {{ uri?: string, name: string, file?: File }} source
 */
export async function appendFile(formData, field, source) {
  const blob = source.file || (await (await fetch(source.uri)).blob());
  formData.append(field, blob, source.name);
}
