// Solo lato client (Image/canvas) — usata da ogni scheda che manda una
// foto al modello (Salute/dieta, Nutrizione, Spese). Ridimensiona e
// ricomprime prima dell'invio: una foto vera da telefono può superare da
// sola il limite di corpo della richiesta (Vercel, ~4.5MB) — capitato
// davvero con una foto di scheda dieta, mai con un singolo scontrino/
// piatto finora, ma lo stesso rischio c'è ovunque si scatti una foto.
// 1800px sul lato lungo resta ben leggibile per il modello. Converte
// anche sempre in JPEG: HEIC (il formato di scatto di iPhone) non è
// detto sia supportato lato modello.
export function fileToCompressedImage(file, maxDimension = 1800, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = maxDimension / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      resolve({ base64: dataUrl.split(",")[1] || "", mediaType: "image/jpeg" });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("immagine non leggibile"));
    };
    img.src = url;
  });
}
