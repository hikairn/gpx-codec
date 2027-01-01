import { decode, encode } from "gpx-codec";

const fields = { lat: { error: 1e-6, least: -90, most: 90 } };
const [[{ lat }]] = decode(encode([[{ lat: 46.3962 }]], fields), fields);
if (Math.abs(lat - 46.3962) > 1e-6) throw new Error("The package does not work.");
