-- ============================================================================
-- New wildlife and game-drive photos (added 16 December 2026)
--
-- Adds the August 2026 wildlife photos to the gallery. Wildlife sits under
-- "Views & Wildlife" and is tagged game-drives, so it also shows on the Game
-- Drives card and at /gallery?activity=game-drives. The vehicle and sundowner
-- shots go under "Activities".
--
-- Safe to run twice: it removes these nine rows first, then inserts them.
-- ============================================================================

delete from gallery_images
 where storage_path in (
   '/images/elephants-game-drive.jpg',
   '/images/leopard-resting-grass.jpg',
   '/images/lionesses-sunset-drive.jpg',
   '/images/cheetah-beside-vehicle.jpg',
   '/images/elephants-chobe-floodplain.jpg',
   '/images/lions-resting-shade.jpg',
   '/images/giraffes-feeding-bush.jpg',
   '/images/game-drive-vehicles.jpg',
   '/images/sundowner-bar-vehicle.jpg'
 );

insert into gallery_images (storage_path, alt_text, category, activity_tags, sort_order) values
  ('/images/elephants-game-drive.jpg',       'A breeding herd of elephants crossing the open floodplain beside a Xhabe game drive vehicle full of guests', 'views',      array['game-drives'], 36),
  ('/images/leopard-resting-grass.jpg',      'A leopard lying in short green grass, watching from a few metres off the track',                                'views',      array['game-drives'], 37),
  ('/images/lionesses-sunset-drive.jpg',     'Two lionesses resting on a sandy track at sunset, a few metres from a Xhabe game drive vehicle',               'views',      array['game-drives'], 38),
  ('/images/cheetah-beside-vehicle.jpg',     'A cheetah walking past a parked Xhabe game drive vehicle in open woodland',                                     'views',      array['game-drives'], 39),
  ('/images/elephants-chobe-floodplain.jpg', 'A line of elephants walking along the Chobe floodplain towards the river, with a game drive vehicle beyond', 'views',      array['game-drives'], 40),
  ('/images/lions-resting-shade.jpg',        'Two lions lying together in long grass in the shade of the trees',                                              'views',      array['game-drives'], 41),
  ('/images/giraffes-feeding-bush.jpg',      'Three giraffes browsing at the edge of thick green bush',                                                       'views',      array['game-drives'], 42),
  ('/images/game-drive-vehicles.jpg',        'Two open-sided Xhabe Safari Lodge game drive vehicles parked and ready at the lodge',                          'activities', array['game-drives'], 43),
  ('/images/sundowner-bar-vehicle.jpg',      'Sundowner drinks laid out on the bonnet of a game drive vehicle on the floodplain at dusk',                    'activities', array['sundowner'],   44);
