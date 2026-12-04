# to find the stuff
```
window.before = [...gApp.appdata.datastore.ds.kiMixFader.v];
```
```
gApp.appdata.datastore.ds.kiMixFader.v .map((v,i)=>({ i, before: window.before[i], after: v })) .filter(x => x.before !== x.after)
```
```
gApp.appdata.datastore.setV("kiMixFader",,0.25)
```
``` //buses
window.busBefore = [...gApp.appdata.datastore.ds.koBusFader.v];
```


## Line 5-6 Mix
### Ins
128 = Mic 1 (AT2020)
129 = Guitar In
130 = Line 3
131 = Line 4
132 = Line 5
133 = Line 6
134 = Line 7
135 = Line 8
136 = SPDIF 1
137 = SPDIF 2
138 = ADAT 1
139 = ADAT 2
140 = ADAT 3
141 = ADAT 4
...
### Outs
146 = Main 1-2
148 = Line 3-4
150 = Line 5-6
152 = Line 7-8
154 = Line 9-10

## Headphones Mix
### Ins
320 = Mic In
321 = Guitar in
322 = Line 3
323 = Line 4
324 = Line 5
325 = Line 6
326 = Line 7
327 = Line 8
328 = SPDIF (stereo)
330 = ADAT 1
331 = ADAT 2
332 = ADAT 3
333 = ADAT 4
334 = ADAT 5
335 = ADAT 6
336 = ADAT 7
337 = ADAT 8

### Outs
338 = Main 1-2 (usb stereo)
340 = Line 3-4 (usb stereo)
342 = Line 5-6 (usb stereo)
344 = Line 7-8 (usb stereo)
346 = Line 9-10 (usb stereo, used for loopback internally)
348 = Phones (usb stereo)
350 = Verb (internal effect)


### Master  
koBusFader[10]  
koBusMute[10]

## Mains Mix

### Outs

18= Main
28 = Phones
20 = Line 5-6