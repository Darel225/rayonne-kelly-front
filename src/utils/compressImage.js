/**
 * Compresse et redimensionne une image côté client (navigateur) avant l'envoi au serveur.
 * Permet d'accepter des photos professionnelles 4K/8K (ex: 35 Mo) et de les convertir
 * en images Web ultra-nettes de ~500 Ko - 1 Mo, compatibles avec les limites serveur.
 *
 * @param {File} file Le fichier d'origine
 * @param {Object} options Configuration optionnelle
 * @param {number} options.maxWidth Largeur maximale (défaut: 2560px pour affichage 4K Retina)
 * @param {number} options.maxHeight Hauteur maximale (défaut: 2560px)
 * @param {number} options.quality Qualité JPEG (0.1 à 1.0, défaut: 0.85)
 * @param {string} options.outputType Type MIME de sortie (défaut: 'image/jpeg')
 * @returns {Promise<File>} Le fichier optimisé
 */
export async function compressImage(
  file,
  {
    maxWidth = 2560,
    maxHeight = 2560,
    quality = 0.85,
    outputType = 'image/jpeg',
  } = {}
) {
  // 1. Si ce n'est pas un fichier ou pas une image traitable (ex: SVG, GIF), on renvoie tel quel
  if (!file || !(file instanceof File)) return file;
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file;
  }

  // 2. Si le fichier est déjà petit (< 800 Ko), on peut le conserver
  if (file.size <= 800 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    // Si l'environnement ne supporte pas Image ou Canvas, repli gracieux
    if (typeof window === 'undefined' || !window.HTMLCanvasElement) {
      resolve(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        let { width, height } = img;

        // Calcul des dimensions en conservant le ratio
        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }

        // Amélioration du rendu et lissage haute fidélité
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }

            // Générer un nouveau nom avec l'extension correspondante
            const ext = outputType === 'image/webp' ? '.webp' : '.jpg';
            const baseName = file.name.replace(/\.[^.]+$/, '');
            const optimizedFile = new File([blob], `${baseName}${ext}`, {
              type: outputType,
              lastModified: Date.now(),
            });

            console.log(
              `[Image Optimizer] ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} Mo) -> ${(optimizedFile.size / (1024 * 1024)).toFixed(2)} Mo [${width}x${height}]`
            );

            resolve(optimizedFile);
          },
          outputType,
          quality
        );
      } catch (err) {
        console.warn('[Image Optimizer] Erreur de compression, conservation du fichier original:', err);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      console.warn("[Image Optimizer] Impossible de charger l'image pour compression, conservation originale.");
      resolve(file);
    };

    img.src = objectUrl;
  });
}
