import { decode, encode } from "gpx-codec";

const [[{ lat, lon }]] = decode(encode([[{ lat: 46.3962, lon: 8.0494 }]]));
if (Math.hypot(lat - 46.3962, lon - 8.0494) > 1e-5) throw new Error("The package does not work.");
