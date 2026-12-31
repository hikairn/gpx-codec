import { decode, encode } from "gpx-codec";

const [point] = decode(encode([{ lat: 46.3962, lon: 8.0494 }]));
if (point.lat !== 46.3962 || point.lon !== 8.0494) throw new Error("The package does not work.");
