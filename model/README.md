# 3D files

This first pass builds the car in the browser from `js/model.js`. There is no LiDAR scan and no licensed mesh, so nothing is stored here yet.

When a scan or a Blender export exists, put the glTF or USD files here and point `data/areas.js` at them, the way [garage](https://github.com/iprotsiuk/garage) loads `model/*.glb.txt`.
