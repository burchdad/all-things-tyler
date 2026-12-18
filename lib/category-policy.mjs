export const DIRECTORY_PARENTS = Object.freeze([
  'home', 'realestate', 'professional', 'health', 'family', 'food',
  'automotive', 'transport', 'pets', 'media', 'occasions', 'retail'
]);

// A category label must have an explicit approved mapping. Imported labels with
// no review row, pending, rejected, and custom-needed labels stay private.
export function approvedMappingByLabel(mappings) {
  return new Map(mappings
    .filter(row => row.review_status === 'approved' &&
      typeof row.source_label === 'string' &&
      DIRECTORY_PARENTS.includes(row.approved_parent))
    .map(row => [row.source_label, row.approved_parent]));
}

export function approvedCategoryLabels(labels, approved) {
  return [...new Set((labels || []).filter(label => approved.has(label)))];
}

export function filterPublicDirectory(rows, mappings) {
  const approved = approvedMappingByLabel(mappings);
  const listings = rows
    .map(row => ({ ...row, category_labels: approvedCategoryLabels(row.category_labels, approved) }))
    .filter(row => row.category_labels.length > 0);
  // Never return review metadata for a pending or rejected mapping.
  return {
    listings,
    count: listings.length,
    category_mappings: [...approved].map(([source_label, approved_parent]) => ({
      source_label, approved_parent
    }))
  };
}
