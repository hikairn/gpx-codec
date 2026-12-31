import { compress, decompress } from "gpx-codec";

const file = new TextEncoder().encode('<gpx><trkpt lat="46.3962" lon="8.0494"/></gpx>');
if (Buffer.compare(await decompress(await compress(file)), file))
  throw new Error("The package does not work.");
