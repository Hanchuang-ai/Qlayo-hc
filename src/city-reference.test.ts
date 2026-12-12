import {expect,it} from 'vitest';
import {cityPresets,matchCity} from './location-presets';
it('resolves all city names, including overlaps, without falling back to provincial capitals',()=>{
 expect(cityPresets).toHaveLength(351);
 for(const city of cityPresets)expect(matchCity(city.full),city.full).toBe(city);
 expect(matchCity('安徽省马鞍山市')).toMatchObject({name:'马鞍山'});
 expect(matchCity('吉林省长春市')?.name).toBe('长春');
 expect(matchCity('云南省大理市')?.name).toBe('大理');
 expect(matchCity('北京市朝阳区')?.name).toBe('北京');
 for(const text of ['吉林省','四川省','海南省','北京上海','南京路'])expect(matchCity(text)).toBeUndefined();
});
