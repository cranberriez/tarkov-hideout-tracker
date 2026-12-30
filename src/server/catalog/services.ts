// Static imports allow Next.js to bundle the same adapters used by the CLI.
export { getCatalogObservations } from "../services/catalog-observations";
export * as itemsService from "../services/itemsJson";
export * as hideoutService from "../services/hideoutJson";
export * as questsService from "../services/questsJson";
export * as tradersService from "../services/tradersJson";
export * as recipesService from "../services/itemAcquisitionJson";
export * as relationsQuery from "../queries/getItemRelationsData";
export * as usageQuery from "../queries/getItemUsageData";
export * as acquisitionQuery from "../queries/getItemAcquisitionTreeData";
