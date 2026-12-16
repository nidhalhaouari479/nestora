-- Images d'origine trop lourdes : les universités et quelques photos de démonstration pointent vers
-- /images/tunis|welcome|auth.png (2 à 3 Mo chacune). L'app sert des copies JPEG (~200 Ko) en .jpg.
update public.universities
set image_url = regexp_replace(image_url, '^/images/(tunis|welcome|auth)\.png$', '/images/\1.jpg')
where image_url ~ '^/images/(tunis|welcome|auth)\.png$';

update public.listing_photos
set url = regexp_replace(url, '^/images/(tunis|welcome|auth)\.png$', '/images/\1.jpg')
where url ~ '^/images/(tunis|welcome|auth)\.png$';
