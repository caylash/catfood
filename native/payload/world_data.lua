local read_board=mc.scoreboard
local read_recipes=mc.recipes
function mc.recipes(output,limit,offset)
    local rows,total=read_recipes(output,limit,offset)
    json.array(rows)
    for _,recipe in ipairs(rows)do
        if recipe.ingredients then
            json.array(recipe.ingredients)
            for _,ingredient in ipairs(recipe.ingredients)do json.array(ingredient.options)end
        end
    end
    return rows,total
end
local read_tab=mc.tab_list
function mc.tab_list()
    local rows=read_tab()
    if rows then json.array(rows)end
    return rows
end
function mc.scoreboard()
    local board=read_board()
    if not board then return nil end
    json.array(board.objectives);json.array(board.teams);json.array(board.displays)
    for _,objective in ipairs(board.objectives)do json.array(objective.scores)end
    for _,team in ipairs(board.teams)do json.array(team.members)end
    if board.sidebar then json.array(board.sidebar.lines)end
    return board
end
local native=__catfood_chat
__catfood_chat=nil
local watchers={}
local timer,skipped_total
local serial=0
local kinds={[0]='chat',[1]='system',[2]='actionbar'}
local function call(name)
    local ok,a,b,c=pcall(native[name])
    if not ok then return nil,tostring(a)end
    return a,b,c
end
local function close_if_idle()
    if next(watchers)then return end
    if timer then timer:disconnect();timer=nil end
    call('close')
end
local function pulse()
    local rows,lost,skipped=call('poll');if not rows then error(lost,0)end
    skipped_total=skipped_total+skipped
    local current={};for record in next,watchers do current[#current+1]=record end
    table.sort(current,function(a,b)return a.order<b.order end)
    for _,message in ipairs(rows)do
        message.kind=kinds[message.position];message.dropped=lost+skipped_total
        for _,record in ipairs(current)do
            if watchers[record]and(record.kind=='all'or record.kind==message.kind)then
                local copy={};for key,value in next,message do copy[key]=value end
                record.callback(copy)
            end
        end
    end
end
function catfood.on_chat(callback,kind)
    if type(callback)~='function'then error('chat callback must be a function',2)end
    kind=kind==nil and'all'or kind
    if kind~='all'and kind~='chat'and kind~='system'and kind~='actionbar'then error('chat kind must be all, chat, system or actionbar',2)end
    local count=0;for _ in next,watchers do count=count+1 end;if count>=32 then error('chat listener limit reached (32)',2)end
    if count==0 then
        local ok,why=call('open');if not ok then return nil,why end
        local started,result=pcall(catfood.every,.05,pulse)
        if not started then call('close');return nil,tostring(result)end
        timer=result;skipped_total=0
    end
    serial=serial+1
    local record={callback=callback,kind=kind,order=serial};watchers[record]=true
    return {disconnect=function()
        if not watchers[record]then return false end
        watchers[record]=nil;close_if_idle();return true
    end}
end
