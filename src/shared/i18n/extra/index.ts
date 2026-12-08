import { PAIRS as discover } from "./discover";
import { PAIRS as housing } from "./housing";
import { PAIRS as movein } from "./movein";
import { PAIRS as rent } from "./rent";
import { PAIRS as profile } from "./profile";
import { PAIRS as common } from "./common";

export const EXTRA_PAIRS: [string, string, string][] = [...common, ...discover, ...housing, ...movein, ...rent, ...profile];
