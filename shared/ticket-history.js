/** Los textos de creación, adjuntos y auditoría no son comentarios de conversación. */
export function isCommentHistoryEntry(entry) {
  return Boolean(entry && (entry.tipo === 'comentario' || entry.tipo === 'nota-interna'
    || (!entry.tipo && entry.accion === 'Comentario')));
}
